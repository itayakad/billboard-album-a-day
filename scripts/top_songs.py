#!/usr/bin/env python3
"""Write web/public/top_songs.json: each album's most popular track, by Deezer's track rank.

Deezer's public API needs no key. Spotify no longer exposes track popularity to new apps.
Results are cached in .deezer_cache.json so re-runs only fetch albums not seen before.

    python3 scripts/top_songs.py
"""

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALBUMS = ROOT / "web/public/albums.json"
OUT = ROOT / "web/public/top_songs.json"
CACHE = ROOT / ".deezer_cache.json"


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


def norm(s: str) -> str:
    s = re.sub(r"\(.*?\)|\[.*?\]", "", s.lower())
    return re.sub(r"[^a-z0-9]", "", s.replace("&", "and"))


def find_album(title: str, performer: str):
    main = re.split(r"\s+(?:&|featuring|feat\.?|x|with|and)\s+|,", performer, flags=re.I)[0]
    t, a = norm(title), norm(main)
    for q in (f'artist:"{main}" album:"{title}"', f"{title} {main}"):
        for al in get("https://api.deezer.com/search/album?" + urllib.parse.urlencode({"q": q})).get("data", []):
            name, art = norm(al["title"]), norm(al["artist"]["name"])
            if art and (art in a or a in art) and t and (name == t or name.startswith(t) or t.startswith(name)):
                return al
    return None


def top_song(title: str, performer: str):
    al = find_album(title, performer)
    if not al:
        return None
    tracks = get(f"https://api.deezer.com/album/{al['id']}/tracks?limit=200").get("data", [])
    if not tracks:
        return None
    best = max(tracks, key=lambda x: x.get("rank", 0))
    return {"song": best.get("title_short") or best["title"], "deezerAlbum": al["id"]}


def resolve(albums: list, indices) -> int:
    """Add the top song for albums[i] (each i) to top_songs.json if missing. Returns how many were added."""
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    added = 0
    for i in indices:
        a = albums[i]
        if a["id"] in out:
            continue
        hit = top_song(a["title"], a["performer"])
        print(f"  top song: {a['title']} -> {hit['song'] if hit else 'no match'}")
        if hit:
            out[a["id"]] = hit["song"]
            added += 1
    if added:
        OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    return added


def prune(albums: list) -> int:
    """Drop top songs for albums no longer in albums.json (after a rebuild). Returns how many were dropped."""
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    ids = {a["id"] for a in albums}
    kept = {k: v for k, v in out.items() if k in ids}
    if len(kept) != len(out):
        OUT.write_text(json.dumps(kept, separators=(",", ":"), ensure_ascii=False))
    return len(out) - len(kept)


def main():
    """Backfill every album (manual use; the daily job does a few days at a time).

    --prune only removes entries for albums that left albums.json (no network)."""
    albums = json.loads(ALBUMS.read_text())
    if "--prune" in sys.argv[1:]:
        print(f"pruned {prune(albums)} top songs for albums no longer in albums.json")
        return
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    for i, a in enumerate(albums):
        if a["id"] in cache:
            continue
        cache[a["id"]] = top_song(a["title"], a["performer"])
        print(
            f"{i + 1}/{len(albums)} {a['title']} — {a['performer']}: {(cache[a['id']] or {}).get('song', 'no match')}"
        )
        if i % 25 == 0:
            CACHE.write_text(json.dumps(cache))
        time.sleep(0.15)
    CACHE.write_text(json.dumps(cache))
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    out.update({k: v["song"] for k, v in cache.items() if v})
    OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    print(f"wrote {len(out)}/{len(albums)} top songs")


if __name__ == "__main__":
    main()
