#!/usr/bin/env python3
"""Set each album's `runtime` in collection.json: total length in seconds, for the Length stat.

Sums the track lengths from iTunes (album id from appleUrl, else a search); falls back to Deezer's album
duration (search, or the deezerAlbum in preview_overrides.json). iTunes sometimes has a single or a
deluxe edition instead of the album, so a total outside SANE (20-100 min) is checked against Deezer's
matching editions, and the shortest full-length one wins. Albums that already have a runtime are skipped
unless --force. scripts/runtime_overrides.json (hand-kept) has the last word: a length in seconds, or
null to show none rather than a wrong one.

    python3 scripts/runtime.py [--force]
"""

import argparse
import re
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import album_data  # noqa: E402
import previews  # noqa: E402
from previews import apple_id, get, same  # noqa: E402

_itunes: dict[str, int] = {}
_names: dict[str, str] = {}
SANE = (20 * 60, 100 * 60)


def prefetch_itunes(ids: list[str], batch: int = 10):
    """Total track milliseconds per iTunes album id, many albums per request."""
    for i in range(0, len(ids), batch):
        chunk = ids[i : i + batch]
        r = get(f"https://itunes.apple.com/lookup?entity=song&limit=200&id={','.join(chunk)}")
        for c in chunk:
            _itunes.setdefault(c, 0)
        for x in r.get("results", []):
            if x.get("wrapperType") == "collection":
                _names[str(x["collectionId"])] = x.get("collectionName", "")
            if x.get("wrapperType") == "track" and x.get("trackTimeMillis"):
                _itunes[str(x["collectionId"])] = _itunes.get(str(x["collectionId"]), 0) + x["trackTimeMillis"]
        previews.time.sleep(3)


def itunes_seconds(collection_id: str) -> int:
    if collection_id not in _itunes:
        prefetch_itunes([collection_id])
    return round(_itunes[collection_id] / 1000)


def deezer_seconds(album: dict, deezer_album: str | None = None) -> int:
    if not deezer_album:
        q = urllib.parse.quote(f"{album['performer']} {album['title']}")
        for c in get(f"https://api.deezer.com/search/album?q={q}").get("data", []):
            if same(c.get("title", ""), album["title"]) and same(
                c.get("artist", {}).get("name", ""), album["performer"]
            ):
                deezer_album = c["id"]
                break
    return int(get(f"https://api.deezer.com/album/{deezer_album}").get("duration") or 0) if deezer_album else 0


def deezer_editions(album: dict) -> list[int]:
    """Durations (seconds) of every Deezer album matching the title and artist."""
    q = urllib.parse.quote(f"{album['performer']} {album['title']}")
    out = []
    for c in get(f"https://api.deezer.com/search/album?q={q}").get("data", [])[:8]:
        if same(c.get("title", ""), album["title"]) and same(c.get("artist", {}).get("name", ""), album["performer"]):
            out.append(int(get(f"https://api.deezer.com/album/{c['id']}").get("duration") or 0))
    return [d for d in out if d]


FULL = 25 * 60  # shorter than this is a single or an EP
EXTRA = re.compile(r"deluxe|expanded|edition|anniversary|remaster|bonus|super|legacy|collector", re.I)


def pick(secs: int, name: str, editions: list[int]) -> int | None:
    """A sane iTunes total stands. A long one stands too unless iTunes has a deluxe/expanded edition, which
    gives way to the shortest full-length Deezer edition. A short one (a single or EP) is replaced by the
    shortest full-length Deezer edition, or dropped (None) rather than shown wrong."""
    full = [d for d in editions if d >= FULL]
    if SANE[0] <= secs <= SANE[1]:
        return secs
    if secs > SANE[1]:
        return min(full) if EXTRA.search(name) and full else secs
    return min(full) if full else None


def find(album: dict, override: dict | None = None) -> int | None:
    o = override or {}
    if o.get("deezerAlbum"):
        return deezer_seconds(album, o["deezerAlbum"]) or None
    cid = o.get("itunesAlbum") or apple_id(album)
    secs = itunes_seconds(cid) if cid else 0
    if secs < FULL and (alt := previews.itunes_search(album)) and alt != cid:  # the link may be a single
        cid, secs = alt, max(secs, itunes_seconds(alt))
    if SANE[0] <= secs <= SANE[1]:
        return secs
    return pick(secs, _names.get(cid or "", ""), deezer_editions(album))


FIXES = album_data.ROOT / "scripts/runtime_overrides.json"


def main(argv=None, path: Path | None = None, overrides_path: Path | None = None, fixes_path: Path | None = None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args(argv)
    albums = album_data.load(path)
    todo = [a for a in albums if args.force or not a.get("runtime")]
    overrides = previews.load_overrides(overrides_path)
    prefetch_itunes([c for a in todo if (c := apple_id(a))])
    found, missing = {}, []
    for i, a in enumerate(todo, 1):
        secs = find(a, overrides.get(a["id"]))
        found[a["id"]] = {"runtime": secs}  # None removes a wrong one
        if not secs:
            missing.append(f"{a['id']} {a['title']} — {a['performer']}")
        if i % 100 == 0:
            album_data.set_fields(found, path)
            print(f"{i}/{len(todo)}", flush=True)
    fixes = previews.load_overrides(fixes_path or FIXES)
    found.update({k: {"runtime": v["runtime"]} for k, v in fixes.items()})
    album_data.set_fields(found, path)
    print(f"{len(found)} runtimes set, {len(missing)} without one")
    for m in missing:
        print("  none:", m)
    return missing


if __name__ == "__main__":
    main()
