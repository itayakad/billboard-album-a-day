#!/usr/bin/env python3
"""Write web/public/extra_stats.json: weeks at #1 and weeks in the top 10 for every album in albums.json.

Kept separate from albums.json so it can be rebuilt independently. Keyed by album id
(same hash as build_app_data.py: sha1 of normalized "title|performer").
"""

import hashlib
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from rank_albums import MISSING_WEEK, normalize  # noqa: E402

CSV = ROOT / "billboard-200-1967-2026.csv"


def album_id(title: str, performer: str) -> str:
    """Same id as build_app_data.py: sha1 of normalized "title|performer", first 10 hex chars."""
    key = normalize(pd.Series([title]))[0] + "|" + normalize(pd.Series([performer]))[0]
    return hashlib.sha1(key.encode()).hexdigest()[:10]


def chart_stats(df: pd.DataFrame) -> pd.DataFrame:
    """Per album id: weeks at #1, weeks in the top 10, first and last chart week."""
    df = df.copy()
    df["chart_week"] = pd.to_datetime(df["chart_week"])
    df = df[df["chart_week"] != MISSING_WEEK]
    key = normalize(df["title"]) + "|" + normalize(df["performer"])
    df["id"] = key.map(lambda k: hashlib.sha1(k.encode()).hexdigest()[:10])
    rank = df["current_week"].astype(int)
    g = df.assign(no1=rank == 1, top10=rank <= 10).groupby("id")
    return g.agg(
        weeks_at_1=("no1", "sum"), weeks_top10=("top10", "sum"), first=("chart_week", "min"), last=("chart_week", "max")
    )


def track_counts(cache: dict) -> dict:
    """Album URL (no query string) -> track count, from the iTunes cache."""
    out = {}
    for results in cache.values():
        for r in results or []:
            if r.get("collectionViewUrl") and r.get("trackCount"):
                out[r["collectionViewUrl"].split("?")[0]] = r["trackCount"]
    return out


def build(albums: list, stats: pd.DataFrame, tracks_by_url: dict) -> dict:
    out = {}
    for a in albums:
        if a["id"] not in stats.index:
            continue
        r = stats.loc[a["id"]]
        out[a["id"]] = {
            "weeks_at_1": int(r.weeks_at_1),
            "weeks_top10": int(r.weeks_top10),
            "first": r["first"].strftime("%Y-%m-%d"),
            "last": r["last"].strftime("%Y-%m-%d"),
        }
        t = tracks_by_url.get((a.get("appleUrl") or "").split("?")[0])
        if t:
            out[a["id"]]["tracks"] = int(t)
    return out


def main():
    df = pd.read_csv(CSV, usecols=["chart_week", "current_week", "title", "performer"])
    cache_path = ROOT / ".itunes_cache.json"
    cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    albums = json.loads((ROOT / "web/public/albums.json").read_text())
    out = build(albums, chart_stats(df), track_counts(cache))
    out_path = ROOT / "web/public/extra_stats.json"
    old = json.loads(out_path.read_text()) if out_path.exists() else {}
    for aid, stats in out.items():  # no iTunes cache entry (e.g. fresh checkout): keep the known track count
        if "tracks" not in stats and "tracks" in old.get(aid, {}):
            stats["tracks"] = old[aid]["tracks"]
    out_path.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {len(out)} albums ({len(albums) - len(out)} not matched)")


if __name__ == "__main__":
    main()
