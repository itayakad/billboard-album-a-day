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


def keep_order(previous: list, albums: list) -> list:
    """Put each album that was already in `previous` back on its old index; new albums fill the freed slots.

    `albums` is the new list (pinned first, then shuffled newcomers). Albums that left the list free their
    slot for the next newcomer, so every other day of the schedule stays the same.
    """
    new_ids = {a["id"] for a in albums}
    by_id = {a["id"]: a for a in albums}
    old_ids = {a["id"] for a in previous}
    newcomers = iter([a for a in albums if a["id"] not in old_ids])
    out = [by_id[a["id"]] if a["id"] in new_ids else next(newcomers, None) for a in previous]
    out += list(newcomers)  # the list grew
    return [a for a in out if a is not None]  # the list shrank


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rankings", default=str(ROOT / "rankings.csv"))
    ap.add_argument("--out", default=str(ROOT / "web/public/albums.json"))
    ap.add_argument("--top", type=int, default=1000)
    ap.add_argument("--limit", type=int, default=None, help="only enrich the first N (testing)")
    ap.add_argument("--delay", type=float, default=3.0, help="seconds between uncached iTunes calls")
    ap.add_argument("--seed", type=int, default=20261203, help="fixed shuffle seed for the daily order")
    ap.add_argument("--no-itunes", action="store_true", help="skip iTunes lookups (no art / Apple links)")
    ap.add_argument(
        "--previous",
        default=None,
        help="existing albums.json: reuse its iTunes/Spotify fields for albums already in it (no lookup)",
    )
    ap.add_argument(
        "--pin-days",
        type=int,
        default=0,
        help="keep the first N entries of --previous at the front (days already served or blurbed)",
    )
    ap.add_argument(
        "--keep-order",
        action="store_true",
        help="with --previous: albums still in the top N keep their exact day; only the slots of albums that "
        "dropped out get new albums (in shuffled order), so the rest of everyone's schedule is unchanged",
    )
    args = ap.parse_args()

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

    # Daily order: a fixed shuffle so the list position never hints at the ranking.
    random.Random(args.seed).shuffle(albums)
    # Pinned days keep their album (and stay in the list even if they fell out of the new top N).
    pinned = [a | {"rank": int(rank_by_id.get(a["id"], a["rank"]))} for a in pinned]
    albums = keep_order(prev, pinned + albums) if args.keep_order and prev else pinned + albums

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(albums, indent=1))
    print(f"Wrote {len(albums)} albums to {out}; unmatched: {len(unmatched)}")
    for u in unmatched:
        print("  UNMATCHED", u)


if __name__ == "__main__":
    main()
