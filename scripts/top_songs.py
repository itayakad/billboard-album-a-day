#!/usr/bin/env python3
"""Set each album's topSong in collection.json: its most popular track, by Deezer's track rank.

Deezer's public API needs no key. Spotify no longer exposes track popularity to new apps.
Results are cached in .deezer_cache.json so re-runs only fetch albums not seen before.
scripts/top_song_overrides.json (album id -> {"album", "song"}) is hand-curated for albums Deezer can't
match reliably (mostly soundtracks and albums not on streaming); it always wins.

    python3 scripts/top_songs.py
"""

import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import album_data  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".deezer_cache.json"
OVERRIDES = ROOT / "scripts/top_song_overrides.json"


def apply_overrides(out: dict, ids: set) -> dict:
    """The hand-picked songs, over whatever Deezer gave (only for albums still listed)."""
    overrides = json.loads(OVERRIDES.read_text()) if OVERRIDES.exists() else {}
    return {**out, **{k: v["song"] for k, v in overrides.items() if k in ids}}


def get(url: str) -> dict:
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "album-a-day/1.0"})
            data = json.load(urllib.request.urlopen(req, timeout=30))
            if isinstance(data, dict) and data.get("error", {}).get("code") == 4:  # quota: wait
                time.sleep(5)
                continue
            return data
        except Exception:
            time.sleep(2 * (attempt + 1))
    return {}


# Chart credits that aren't an artist: match these albums on the title alone.
NO_ARTIST = re.compile(r"^(soundtrack|various artists|original .*cast.*)$", re.I)


def fold(s: str) -> str:
    """Lowercase ASCII: "Björk" -> "bjork"."""
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()


def norm(s: str) -> str:
    s = fold(s).replace("&", "and")
    stripped = re.sub(r"[^a-z0-9]", "", re.sub(r"\(.*?\)|\[.*?\]", "", s))
    return stripped or re.sub(r"[^a-z0-9]", "", s)  # "[Hybrid Theory]" is all brackets: keep it


def title_match(name: str, t: str) -> bool:
    if not (name and t):
        return False
    if name == t or name.startswith(t) or t.startswith(name):
        return True
    return min(len(name), len(t)) >= 6 and (t in name or name in t)


def search_albums(q: str) -> list:
    return get("https://api.deezer.com/search/album?" + urllib.parse.urlencode({"q": q})).get("data", [])


def itunes_album(apple_url: str) -> tuple[str, set[str]]:
    """(normalized artist, normalized track names) of the album behind an Apple Music album link.
    Empty for search links."""
    m = re.search(r"/album/[^/]+/(\d+)", apple_url or "")
    if not m:
        return "", set()
    time.sleep(3)  # iTunes allows ~20 calls a minute
    res = get(f"https://itunes.apple.com/lookup?id={m.group(1)}&entity=song&limit=200").get("results", [])
    artist = next((norm(r.get("artistName", "")) for r in res if r.get("wrapperType") == "collection"), "")
    return artist, {norm(r["trackName"]) for r in res if r.get("trackName")}


def same_tracks(deezer_id: int, reference: set[str]) -> bool:
    """Whether a Deezer album shares most of its tracks with the reference tracklist."""
    tracks = get(f"https://api.deezer.com/album/{deezer_id}/tracks?limit=200").get("data", [])
    names = [norm(x.get("title_short") or x.get("title", "")) for x in tracks]
    shared = sum(1 for n in names if n and n in reference)
    return shared >= min(3, len(reference)) and shared >= len(names) / 2


def find_album(title: str, performer: str, apple_url: str = ""):
    """The album on Deezer. Artist + title must match; failing that (soundtracks, renamed acts such as the
    Dixie Chicks), any album with the title whose tracks match the iTunes tracklist."""
    main = re.split(r"\s+(?:&|featuring|feat\.?|x|with|and)\s+|,", performer, flags=re.I)[0]
    t, a = norm(title), norm(main)
    clean_title = re.sub(r"\s*\((?:soundtrack|.*cast.*)\)\s*$", "", title, flags=re.I)
    if not NO_ARTIST.match(performer.strip()):
        for q in dict.fromkeys(
            [f'artist:"{main}" album:"{clean_title}"', f"{clean_title} {main}", fold(f"{clean_title} {main}")]
        ):
            for al in search_albums(q):
                name, art = norm(al["title"]), norm(al["artist"]["name"])
                if art and (art in a or a in art) and title_match(name, t):
                    return al
    itunes_artist, reference = itunes_album(apple_url)
    if not reference:
        return None
    seen = set()
    for q in (f"{clean_title} soundtrack", clean_title, f"{clean_title} {main}"):
        for al in search_albums(q)[:8]:
            art = norm(al["artist"]["name"])
            # Same artist as on iTunes (covers and tribute albums reuse the track names).
            if not (art and itunes_artist and (art in itunes_artist or itunes_artist in art)):
                continue
            if al["id"] in seen or not title_match(norm(al["title"]), t):
                continue
            seen.add(al["id"])
            if same_tracks(al["id"], reference):
                return al
    return None


def top_song(title: str, performer: str, apple_url: str = ""):
    al = find_album(title, performer, apple_url)
    if not al:
        return None
    tracks = get(f"https://api.deezer.com/album/{al['id']}/tracks?limit=200").get("data", [])
    if not tracks:
        return None
    best = max(tracks, key=lambda x: x.get("rank", 0))
    return {"song": best.get("title_short") or best["title"], "deezerAlbum": al["id"]}


def main():
    """Backfill every album missing a top song (misses are retried on each run)."""
    albums = album_data.load()
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    for i, a in enumerate(albums):
        if cache.get(a["id"]):  # retry earlier misses: matching improves over time
            continue
        cache[a["id"]] = top_song(a["title"], a["performer"], a.get("appleUrl", ""))
        print(
            f"{i + 1}/{len(albums)} {a['title']} — {a['performer']}: {(cache[a['id']] or {}).get('song', 'no match')}"
        )
        if i % 25 == 0:
            CACHE.write_text(json.dumps(cache))
        time.sleep(0.15)
    CACHE.write_text(json.dumps(cache))
    ids = {a["id"] for a in albums}
    out = {a["id"]: a["topSong"] for a in albums if a.get("topSong")}
    out.update({k: v["song"] for k, v in cache.items() if v and k in ids})
    out = apply_overrides(out, ids)
    album_data.set_fields({k: {"topSong": v} for k, v in out.items()})
    print(f"wrote {len(out)}/{len(albums)} top songs")


if __name__ == "__main__":
    main()
