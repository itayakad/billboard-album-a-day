#!/usr/bin/env python3
"""Set each album's `preview` in collection.json: a 30-second clip for the snippet game.

Prefers the album's topSong, else its first track with a clip.

  iTunes (album id from appleUrl, else a search):  {"source": "itunes", "url": ..., "track": ...}
  Deezer fallback:                                 {"source": "deezer", "deezerId": ..., "track": ...}

iTunes clip URLs are stable, so they're stored. Deezer's are signed and expire within hours, so only the
track id is stored and the app asks Deezer for a fresh URL when the clip is played (web/src/lib/preview.ts).
Albums that already have a preview are skipped unless --force. Albums with no clip anywhere get none; list
them in daily_excluded.json so they're never a daily album.

    python3 scripts/previews.py [--force] [--id ID]
"""

import argparse
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import album_data  # noqa: E402
from top_songs import norm  # noqa: E402

# Hand-kept, for albums the search can't match: album id -> {"itunesAlbum": id} or {"deezerAlbum": id}
OVERRIDES = album_data.ROOT / "scripts/preview_overrides.json"


def load_overrides(path: Path | None = None) -> dict:
    path = path or OVERRIDES
    return json.loads(path.read_text()) if path.exists() else {}


def get(url: str) -> dict:
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "album-a-day/1.0"})
            data = json.load(urllib.request.urlopen(req, timeout=30))
            if isinstance(data, dict) and data.get("error", {}).get("code") == 4:  # Deezer quota: wait
                time.sleep(5)
                continue
            return data
        except Exception:
            time.sleep(3 * (attempt + 1))
    return {}


def apple_id(album: dict) -> str | None:
    m = re.search(r"/(\d+)(?:\?|$)", album.get("appleUrl") or "")
    return m.group(1) if m else None


def pick_track(tracks: list[tuple[str, str]], top_song: str | None) -> tuple[str, str] | None:
    """tracks: (name, clip) in album order, clip-less ones already dropped. The top song if it's there
    (bracketed suffixes like "(Remastered)" ignored), else the first track."""
    if not tracks:
        return None
    want = norm(top_song or "")
    return next((t for t in tracks if want and norm(t[0]) == want), tracks[0])


def same(a: str, b: str) -> bool:
    """Loose title/artist match: equal after normalizing, or one starts with the other ("? (Deluxe)")."""
    a, b = norm(a), norm(b)
    return bool(a and b) and (a == b or a.startswith(b) or b.startswith(a))


_itunes: dict[str, list[tuple[str, str]]] = {}


def prefetch_itunes(ids: list[str], batch: int = 10):
    """Look up many albums' tracks per request (iTunes allows ~20 requests a minute)."""
    for i in range(0, len(ids), batch):
        chunk = ids[i : i + batch]
        r = get(f"https://itunes.apple.com/lookup?entity=song&limit=200&id={','.join(chunk)}")
        for c in chunk:
            _itunes.setdefault(c, [])
        for x in r.get("results", []):
            if x.get("wrapperType") == "track" and x.get("previewUrl"):
                _itunes.setdefault(str(x["collectionId"]), []).append((x["trackName"], x["previewUrl"]))
        time.sleep(3)


def itunes_tracks(collection_id: str) -> list[tuple[str, str]]:
    if collection_id not in _itunes:
        prefetch_itunes([collection_id])
    return _itunes[collection_id]


def itunes_search(album: dict) -> str | None:
    term = urllib.parse.quote(f"{album['performer']} {album['title']}")
    r = get(f"https://itunes.apple.com/search?entity=album&limit=10&term={term}")
    for c in r.get("results", []):
        if same(c.get("collectionName", ""), album["title"]) and same(c.get("artistName", ""), album["performer"]):
            return str(c["collectionId"])
    return None


def deezer_album_tracks(album_id) -> list[tuple[str, str]]:
    tr = get(f"https://api.deezer.com/album/{album_id}/tracks?limit=100").get("data", [])
    return [(t["title"], str(t["id"])) for t in tr if t.get("preview")]


def deezer_tracks(album: dict) -> list[tuple[str, str]]:
    """(name, track id) for the best-matching Deezer album."""
    q = urllib.parse.quote(f"{album['performer']} {album['title']}")
    for c in get(f"https://api.deezer.com/search/album?q={q}").get("data", []):
        if same(c.get("title", ""), album["title"]) and same(c.get("artist", {}).get("name", ""), album["performer"]):
            return deezer_album_tracks(c["id"])
    return []


def find(album: dict, override: dict | None = None) -> dict | None:
    o = override or {}
    top = album.get("topSong")
    if o.get("deezerAlbum"):
        t = pick_track(deezer_album_tracks(o["deezerAlbum"]), top)
        return {"source": "deezer", "deezerId": t[1], "track": t[0]} if t else None
    cid = o.get("itunesAlbum") or apple_id(album) or itunes_search(album)
    if cid and (t := pick_track(itunes_tracks(cid), top)):
        return {"source": "itunes", "url": t[1], "track": t[0]}
    if t := pick_track(deezer_tracks(album), top):
        return {"source": "deezer", "deezerId": t[1], "track": t[0]}
    return None


def main(argv=None, path: Path | None = None, overrides_path: Path | None = None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="look up albums that already have a preview")
    ap.add_argument("--id", help="only this album id")
    args = ap.parse_args(argv)
    albums = album_data.load(path)
    todo = [a for a in albums if (args.force or "preview" not in a) and (not args.id or a["id"] == args.id)]
    overrides = load_overrides(overrides_path)
    prefetch_itunes([c for a in todo if (c := apple_id(a))])
    found, missing = {}, []
    for i, a in enumerate(todo, 1):
        p = find(a, overrides.get(a["id"]))
        if p:
            found[a["id"]] = {"preview": p}
        else:
            missing.append(f"{a['id']} {a['title']} — {a['performer']}")
        if i % 50 == 0:  # save as we go: a long run can be stopped and resumed
            album_data.set_fields(found, path)
            print(f"{i}/{len(todo)}", flush=True)
    album_data.set_fields(found, path)
    print(f"{len(found)} previews set, {len(missing)} without a clip")
    for m in missing:
        print("  no clip:", m)
    return missing


if __name__ == "__main__":
    main()
