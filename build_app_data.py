#!/usr/bin/env python3
"""Build web/public/albums.json: top-N albums from rankings.csv, enriched with iTunes art and links."""

import argparse
import hashlib
import json
import random
import time
import urllib.parse
import urllib.request
from difflib import SequenceMatcher
from pathlib import Path

import pandas as pd

from rank_albums import normalize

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


def score(album_title: str, performer: str, res: dict) -> float:
    ours, theirs = norm1(album_title), norm1(res.get("collectionName", ""))
    t = SequenceMatcher(None, ours, theirs).ratio()
    if ours and theirs.startswith(ours):  # "Hamilton (Original Broadway Cast Recording)", "21 (Deluxe)"
        t = max(t, 0.95)
    a = SequenceMatcher(None, norm1(performer), norm1(res.get("artistName", ""))).ratio()
    return 0.6 * t + 0.4 * a


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rankings", default=str(ROOT / "rankings.csv"))
    ap.add_argument("--out", default=str(ROOT / "web/public/albums.json"))
    ap.add_argument("--top", type=int, default=1000)
    ap.add_argument("--limit", type=int, default=None, help="only enrich the first N (testing)")
    ap.add_argument("--delay", type=float, default=3.0, help="seconds between uncached iTunes calls")
    ap.add_argument("--seed", type=int, default=20261203, help="fixed shuffle seed for the daily order")
    ap.add_argument("--no-itunes", action="store_true", help="skip iTunes lookups (no art / Apple links)")
    args = ap.parse_args()

    df = pd.read_csv(args.rankings).sort_values("rank").head(args.top)
    if args.limit:
        df = df.head(args.limit)
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}

    albums, unmatched = [], []
    for i, row in enumerate(df.itertuples(index=False), 1):
        title, performer = str(row.title), str(row.performer)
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
                "id": hashlib.sha1(f"{norm1(title)}|{norm1(performer)}".encode()).hexdigest()[:10],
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

    # Daily order: a fixed shuffle so the list position never hints at the ranking.
    random.Random(args.seed).shuffle(albums)

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(albums, indent=1))
    print(f"Wrote {len(albums)} albums to {out}; unmatched: {len(unmatched)}")
    for u in unmatched:
        print("  UNMATCHED", u)


if __name__ == "__main__":
    main()
