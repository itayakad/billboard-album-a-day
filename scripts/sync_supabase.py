#!/usr/bin/env python3
"""Load the Billboard 200 history and the ranking models' output into Supabase, for building album and movie
pages on demand (supabase/migrations/20261210010000_chart_data.sql). Run after the chart data or a model
changes. Sends chunks to the load-data Edge Function; needs LOAD_TOKEN (same value as the function's secret)
in .env or the environment.

    python3 scripts/sync_supabase.py            # all four tables
    python3 scripts/sync_supabase.py --table album_rankings --dry-run
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sys
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))
from rank_albums import normalize  # noqa: E402

URL = "https://yakbmarzvwjdnoncbhae.supabase.co/functions/v1/load-data"
CHUNK = 2000  # rows per request (the function runs out of memory well above this)


def album_ids(titles: pd.Series, performers: pd.Series) -> pd.Series:
    """The app's album id: sha1(normalize(title)|normalize(performer))[:10]."""
    key = normalize(titles) + "|" + normalize(performers)
    return key.map(lambda k: hashlib.sha1(k.encode()).hexdigest()[:10])


def clean(v):
    """JSON-safe: NaN → None, numpy numbers → Python."""
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    return v.item() if hasattr(v, "item") else v


def records(df: pd.DataFrame) -> list[dict]:
    return [{k: clean(v) for k, v in r.items()} for r in df.to_dict("records")]


def chart_weeks(path: Path) -> list[dict]:
    df = pd.read_csv(path, usecols=["chart_week", "current_week", "title", "performer"])
    df = df.assign(album_id=album_ids(df["title"], df["performer"]))
    df = df.rename(columns={"chart_week": "week", "current_week": "rank"})[["album_id", "week", "rank"]]
    # two chart entries that normalize the same in one week: keep the better position
    df = df.sort_values("rank").drop_duplicates(["album_id", "week"])
    return records(df.sort_values(["album_id", "week"]))


def album_rankings(path: Path) -> list[dict]:
    df = pd.read_csv(path)
    out = pd.DataFrame(
        {
            "album_id": album_ids(df["title"], df["performer"]),
            "rank": df["rank"],
            "title": df["title"].fillna("").astype(str),
            "performer": df["performer"].fillna("").astype(str),
            "debut_week": df["debut_week"],
            "peak": df["peak"],
            "weeks_charted": df["weeks_charted"],
            "score": df["score"].round(4),
            "critic_score": df["critic_score"].round(4),
        }
    )
    return records(out.sort_values("rank").drop_duplicates("album_id"))


def movie_rankings(path: Path) -> list[dict]:
    df = pd.read_csv(path)
    cols = ["film_id", "rank", "title", "year", "imdb_id", "rt_id", "gross", "boxoffice_adj"]
    cols += ["critic", "audience", "imdb_rating", "score"]
    out = df[cols].copy()
    for c in ("gross", "boxoffice_adj"):
        out[c] = out[c].round().astype("Int64")
    for c in ("critic", "audience", "imdb_rating", "score"):
        out[c] = out[c].round(4)
    out = out.astype(object).where(out.notna(), None)
    return records(out.sort_values("rank").drop_duplicates("film_id"))


def movie_weeks(folder: Path) -> list[dict]:
    """Every ranked film's weekend box office ranks (movie_chart_history: films matched to their Mojo release)."""
    import movie_chart_history as mch

    weekends = pd.read_csv(folder / "boxoffice_weekends.csv")
    o = folder / "release_overrides.json"
    overrides = json.loads(o.read_text()) if o.exists() else {}
    matches = mch.match_releases(pd.read_csv(folder / "rankings.csv"), weekends, overrides)
    df = mch.movie_weeks(matches, weekends).sort_values("rank").drop_duplicates(["film_id", "week"])
    return records(df.sort_values(["film_id", "week"]))


SOURCES = {
    "chart_weeks": lambda: chart_weeks(ROOT / "billboard-200-1967-2026.csv"),
    "album_rankings": lambda: album_rankings(ROOT / "rankings.csv"),
    "movie_rankings": lambda: movie_rankings(ROOT / "movies" / "rankings.csv"),
    "movie_weeks": lambda: movie_weeks(ROOT / "movies"),
}


def post(table: str, rows: list[dict], replace: bool, token: str) -> dict:
    body = json.dumps({"table": table, "rows": rows, "replace": replace}).encode()
    req = urllib.request.Request(
        URL, data=body, headers={"Content-Type": "application/json", "x-load-token": token}, method="POST"
    )
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.loads(r.read())


def load_env() -> None:
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"'))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--table", choices=list(SOURCES), action="append", help="only these tables (repeatable)")
    ap.add_argument("--dry-run", action="store_true", help="build the rows and print counts; send nothing")
    args = ap.parse_args()
    load_env()
    token = os.environ.get("LOAD_TOKEN", "")
    if not args.dry_run and not token:
        sys.exit("LOAD_TOKEN is not set (.env or environment)")
    for table in args.table or list(SOURCES):
        rows = SOURCES[table]()
        print(f"{table}: {len(rows)} rows")
        if args.dry_run:
            continue
        for i in range(0, len(rows), CHUNK):
            post(table, rows[i : i + CHUNK], replace=i == 0, token=token)
            print(f"  {min(i + CHUNK, len(rows))}/{len(rows)}")


if __name__ == "__main__":
    main()
