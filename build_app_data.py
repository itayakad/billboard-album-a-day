#!/usr/bin/env python3
"""Build web/public/collection.json: top-N albums from rankings.csv, enriched with iTunes art and links.

With --previous (a copy of the current collection.json), albums already in it keep every field the data
scripts added (Spotify link, stats, top song, colors, blurb); only rank and chart fields are refreshed.
Without it, the result has chart and iTunes fields only: run the scripts in scripts/README.md after."""

import argparse
import hashlib
import json
import random
import sys
import time
import urllib.parse
import urllib.request
from difflib import SequenceMatcher
from pathlib import Path

import pandas as pd

from rank_albums import normalize

sys.path.insert(0, str(Path(__file__).parent / "scripts"))
import corrections  # noqa: E402
from album_data import render  # noqa: E402

ROOT = Path(__file__).parent
CACHE = ROOT / ".itunes_cache.json"


def norm1(s: str) -> str:
    return normalize(pd.Series([s or ""]))[0]


def itunes_search(term: str, cache: dict, delay: float) -> list:
    if term in cache:
        return cache[term]
    url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": term, "entity": "album", "limit": 10, "country": "US"}
    )
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                results = json.load(r).get("results", [])
            break
        except Exception as e:  # 403/429 on rate limit
            wait = 30 * (attempt + 1)
            print(f"  iTunes error ({e}); retrying in {wait}s")
            time.sleep(wait)
    else:
        return []
    cache[term] = results
    CACHE.write_text(json.dumps(cache))
    time.sleep(delay)
    return results


MIN_TITLE = 0.7  # an exact artist match can't carry a wrong album ("Yeezus" -> "ye" scored 0.70 overall)


def title_score(album_title: str, res: dict) -> float:
    ours, theirs = norm1(album_title), norm1(res.get("collectionName", ""))
    t = SequenceMatcher(None, ours, theirs).ratio()
    if ours and theirs.startswith(ours):  # "Hamilton (Original Broadway Cast Recording)", "21 (Deluxe)"
        t = max(t, 0.95)
    return t


def score(album_title: str, performer: str, res: dict) -> float:
    t = title_score(album_title, res)
    if t < MIN_TITLE:
        return 0.0
    a = SequenceMatcher(None, norm1(performer), norm1(res.get("artistName", ""))).ratio()
    return 0.6 * t + 0.4 * a


def keep_slots(prev: list, albums: list) -> list:
    """Order `albums` (rank order) so every album already in `prev` keeps its day; an album that left the
    list is replaced in its slot by the best-ranked newcomer. Leftover newcomers go at the end."""
    by_id = {a["id"]: a for a in albums}
    prev_ids = {a["id"] for a in prev}
    newcomers = iter([a for a in albums if a["id"] not in prev_ids])
    out = [by_id[p["id"]] if p["id"] in by_id else next(newcomers, None) for p in prev]
    return [a for a in out if a is not None] + list(newcomers)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rankings", default=str(ROOT / "rankings.csv"))
    ap.add_argument("--out", default=str(ROOT / "web/public/collection.json"))
    ap.add_argument("--top", type=int, default=1000)
    ap.add_argument("--limit", type=int, default=None, help="only enrich the first N (testing)")
    ap.add_argument("--delay", type=float, default=3.0, help="seconds between uncached iTunes calls")
    ap.add_argument("--seed", type=int, default=20261203, help="fixed shuffle seed for the daily order")
    ap.add_argument("--no-itunes", action="store_true", help="skip iTunes lookups (no art / Apple links)")
    ap.add_argument(
        "--previous",
        default=None,
        help="copy of the current collection.json: albums already in it keep all their fields (no lookup)",
    )
    ap.add_argument(
        "--pin-days",
        type=int,
        default=0,
        help="keep the first N entries of --previous at the front (days already served or blurbed)",
    )
    ap.add_argument(
        "--keep-slots",
        action="store_true",
        help="with --previous: every album still in the list keeps its day; only the days of albums that "
        "left change (to newcomers, best rank first). Use this rather than --pin-days for small changes.",
    )
    args = ap.parse_args()
    if args.keep_slots and not args.previous:
        ap.error("--keep-slots needs --previous")

    df = pd.read_csv(args.rankings).sort_values("rank")
    prev = json.loads(Path(args.previous).read_text()) if args.previous else []
    prev_by_id = {a["id"]: a for a in prev}
    pinned = prev[: args.pin_days]
    pinned_ids = {a["id"] for a in pinned}
    album_id = lambda t, p: hashlib.sha1(f"{norm1(t)}|{norm1(p)}".encode()).hexdigest()[:10]  # noqa: E731
    df["id"] = [album_id(str(t), str(p)) for t, p in zip(df["title"], df["performer"], strict=True)]
    rank_by_id = dict(zip(df["id"], df["rank"], strict=True))
    df = df[~df["id"].isin(pinned_ids)].head(args.top - len(pinned))
    if args.limit:
        df = df.head(args.limit)
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}

    albums, unmatched = [], []
    for i, row in enumerate(df.itertuples(index=False), 1):
        title, performer = str(row.title), str(row.performer)
        old = prev_by_id.get(row.id)
        if old:  # already enriched: keep art, links and genre, refresh rank and chart fields
            albums.append(
                old
                | {
                    "rank": int(row.rank),
                    "peak": int(row.peak),
                    "weeks_charted": int(row.weeks_charted),
                    "weeks_top100": int(row.weeks_top100),
                }
            )
            continue
        results = [] if args.no_itunes else itunes_search(f"{title} {performer}", cache, args.delay)
        if not results and not args.no_itunes:  # retry with title only (various artists, odd performer credits)
            results = itunes_search(title, cache, args.delay)
        best = max(results, key=lambda r: score(title, performer, r), default=None)
        s = score(title, performer, best) if best else 0
        ok = best is not None and s >= 0.6
        if not ok and not args.no_itunes:
            unmatched.append((row.rank, title, performer, best.get("collectionName") if best else None, round(s, 2)))
        q = urllib.parse.quote(f"{title} {performer}")
        art = best.get("artworkUrl100", "").replace("100x100bb", "600x600bb") if ok else None
        albums.append(
            {
                # stable id that doesn't reveal the model rank
                "id": row.id,
                "rank": int(row.rank),
                "title": title,
                "performer": performer,
                "peak": int(row.peak),
                "weeks_charted": int(row.weeks_charted),
                "weeks_top100": int(row.weeks_top100),
                "artwork": art,
                "appleUrl": best.get("collectionViewUrl") if ok else f"https://music.apple.com/us/search?term={q}",
                "releaseYear": str(row.debut_week)[:4],  # iTunes dates are often reissues
                "genre": best.get("primaryGenreName") if ok else None,
                "spotifySearchUrl": f"https://open.spotify.com/search/{q}",
            }
        )
        if i % 25 == 0:
            print(f"{i}/{len(df)} processed")

    if args.keep_slots:  # the schedule stays put except where an album left
        albums = keep_slots(prev, albums)
    else:  # daily order: a fixed shuffle so the list position never hints at the ranking
        random.Random(args.seed).shuffle(albums)
    # Pinned days keep their album (and stay in the list even if they fell out of the new top N).
    albums = [a | {"rank": int(rank_by_id.get(a["id"], a["rank"]))} for a in pinned] + albums

    corrections.apply(albums, corrections.load())  # hand-fixed titles, artists and years
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render(albums))
    print(f"Wrote {len(albums)} albums to {out}; unmatched: {len(unmatched)}")
    for u in unmatched:
        print("  UNMATCHED", u)


if __name__ == "__main__":
    main()
