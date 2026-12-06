#!/usr/bin/env python3
"""Set each album's `runtime` in collection.json (total length in seconds, the Length stat) and its
`stats.tracks` (track count), both from the same edition so they agree.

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
_counts: dict[str, int] = {}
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
                cid = str(x["collectionId"])
                _itunes[cid] = _itunes.get(cid, 0) + x["trackTimeMillis"]
                _counts[cid] = _counts.get(cid, 0) + 1
        previews.time.sleep(3)


def itunes_seconds(collection_id: str) -> int:
    if collection_id not in _itunes:
        prefetch_itunes([collection_id])
    return round(_itunes[collection_id] / 1000)


def deezer_seconds(album: dict, deezer_album: str | None = None) -> tuple[int, int]:
    if not deezer_album:
        q = urllib.parse.quote(f"{album['performer']} {album['title']}")
        for c in get(f"https://api.deezer.com/search/album?q={q}").get("data", []):
            if same(c.get("title", ""), album["title"]) and same(
                c.get("artist", {}).get("name", ""), album["performer"]
            ):
                deezer_album = c["id"]
                break
    if not deezer_album:
        return 0, 0
    d = get(f"https://api.deezer.com/album/{deezer_album}")
    return int(d.get("duration") or 0), int(d.get("nb_tracks") or 0)


def deezer_editions(album: dict) -> list[tuple[int, int]]:
    """(duration in seconds, track count) of every Deezer album matching the title and artist."""
    q = urllib.parse.quote(f"{album['performer']} {album['title']}")
    out = []
    for c in get(f"https://api.deezer.com/search/album?q={q}").get("data", [])[:8]:
        if same(c.get("title", ""), album["title"]) and same(c.get("artist", {}).get("name", ""), album["performer"]):
            d = get(f"https://api.deezer.com/album/{c['id']}")
            out.append((int(d.get("duration") or 0), int(d.get("nb_tracks") or 0)))
    return [e for e in out if e[0]]


FULL = 25 * 60  # shorter than this is a single or an EP
EXTRA = re.compile(r"deluxe|expanded|edition|anniversary|remaster|bonus|super|legacy|collector", re.I)


Edition = tuple[int, int]  # (seconds, tracks)


def pick(itunes: Edition, name: str, editions: list[Edition]) -> Edition | None:
    """A sane iTunes total stands. A long one stands too unless iTunes has a deluxe/expanded edition, which
    gives way to the shortest full-length Deezer edition. A short one (a single or EP) is replaced by the
    shortest full-length Deezer edition, or dropped (None) rather than shown wrong."""
    secs = itunes[0]
    full = sorted(e for e in editions if e[0] >= FULL)
    if SANE[0] <= secs <= SANE[1]:
        return itunes
    if secs > SANE[1]:
        return full[0] if EXTRA.search(name) and full else itunes
    return full[0] if full else None


def find(album: dict, override: dict | None = None) -> Edition | None:
    o = override or {}
    if o.get("deezerAlbum"):
        e = deezer_seconds(album, o["deezerAlbum"])
        return e if e[0] else None
    cid = o.get("itunesAlbum") or apple_id(album)
    secs = itunes_seconds(cid) if cid else 0
    if secs < FULL and (alt := previews.itunes_search(album)) and alt != cid:  # the link may be a single
        if itunes_seconds(alt) > secs:
            cid, secs = alt, itunes_seconds(alt)
    itunes = (secs, _counts.get(cid or "", 0))
    if SANE[0] <= secs <= SANE[1]:
        return itunes
    return pick(itunes, _names.get(cid or "", ""), deezer_editions(album))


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
        e = find(a, overrides.get(a["id"]))
        found[a["id"]] = {"runtime": e[0] if e else None}  # None removes a wrong one
        # no trustworthy edition (or a full-length one with 1-2 tracks): the track count is unknown too
        tracks = e[1] if e and (e[1] > 2 or e[0] < FULL) else None
        found[a["id"]]["stats"] = {**(a.get("stats") or {}), "tracks": tracks}
        if not e:
            missing.append(f"{a['id']} {a.get('title')} — {a.get('performer')}")
        if i % 100 == 0:
            album_data.set_fields(found, path)
            print(f"{i}/{len(todo)}", flush=True)
    fixes = previews.load_overrides(fixes_path or FIXES)
    for k, v in fixes.items():
        found.setdefault(k, {})["runtime"] = v["runtime"]
        if "tracks" in v:
            stats = found[k].get("stats") or next((a.get("stats") or {} for a in albums if a["id"] == k), {})
            found[k]["stats"] = {**stats, "tracks": v["tracks"]}
    album_data.set_fields(found, path)
    print(f"{len(found)} runtimes set, {len(missing)} without one")
    for m in missing:
        print("  none:", m)
    return missing


if __name__ == "__main__":
    main()
