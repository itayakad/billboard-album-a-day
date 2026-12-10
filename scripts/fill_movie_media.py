#!/usr/bin/env python3
"""Fill media, blurbs, awards and poster colors for list movies that have none (new to catalogue.csv), through
the build-item Edge Function's admin mode, which holds the TMDB and Gemini keys. Writes the same files as
tmdb_media.py, movie_blurbs.py, movie_awards.py and movie_colors.py; then run build_movie_data.py.
Needs LOAD_TOKEN (see sync_supabase.py). tmdb_media.py can re-pick stills later for the scene game.

    python3 scripts/fill_movie_media.py [--dry-run]
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))
from sync_supabase import load_env  # noqa: E402

from rank_movies import norm_title  # noqa: E402

MOVIES = ROOT / "movies"
FUNCTIONS = "https://yakbmarzvwjdnoncbhae.supabase.co/functions/v1"
# the project's public anon key (the same one the app ships): lets the request through the functions gateway
ANON = (
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inlha2JtYXJ6dndqZG5vbmNiaGFlIiwicm9sZSI6"
    "ImFub24iLCJpYXQiOjE3OTY1OTk1NzQsImV4cCI6MjExMjE3NTU3NH0.Tk4cPoV4C2NmbVONQt71pnPRcJAVWCns9b8zsLox_7Y"
)
IMG = re.compile(r"^https://image\.tmdb\.org/t/p/\w+(/.+)$")


def call(fn: str, body: dict, token: str | None = None) -> dict:
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {ANON}"}
    if token:
        headers["x-load-token"] = token
    req = urllib.request.Request(f"{FUNCTIONS}/{fn}", data=json.dumps(body).encode(), headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read())


def find_tmdb_id(title: str, year: int, search=None) -> int | None:
    """The TMDB id for a title and year (within one year), the closest title first."""
    hits = (search or (lambda q: call("tmdb-search", {"query": q})))(title).get("results", [])
    want = norm_title(pd.Series([title]))[0]
    ok = [h for h in hits if h.get("year") and abs(h["year"] - year) <= 1]
    ok.sort(key=lambda h: (norm_title(pd.Series([h["title"]]))[0] != want, abs(h["year"] - year)))
    return int(ok[0]["id"]) if ok else None


def path_of(url: str | None) -> str | None:
    m = IMG.match(url or "")
    return m.group(1) if m else None


def split(item: dict) -> tuple[dict, dict | None, dict | None, list | None]:
    """A build-item movie → (media.json entry, blurbs.json entry, awards.json entry, colors)."""
    trailer = item.get("trailer") or ""
    media = {
        "tmdb_id": item.get("tmdbId"),
        "poster": path_of(item.get("poster")),
        "stills": [p for p in map(path_of, item.get("stills") or []) if p],
        "runtime": item.get("runtime"),
        "director": item.get("director"),
        "genres": item.get("genres") or ([item["genre"]] if item.get("genre") else []),
        "overview": item.get("overview"),
        "trailer": trailer.split("v=")[-1] if "v=" in trailer else None,
    }
    blurb = (
        {"blurb": item["blurb"], "source": item.get("blurbSource"), "model": "build-item"}
        if item.get("blurb")
        else None
    )
    awards = {"wins": item["awards"], "oscars": item["oscars"]} if item.get("awards") is not None else None
    return media, blurb, awards, item.get("colors")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="list the movies that need media; fetch nothing")
    a = ap.parse_args()
    load_env()
    files = {n: MOVIES / f"{n}.json" for n in ("media", "blurbs", "awards", "colors")}
    data = {n: json.loads(p.read_text()) if p.exists() else {} for n, p in files.items()}
    cat = pd.read_csv(MOVIES / "catalogue.csv")
    todo = cat[~cat["film_id"].isin(data["media"])]
    print(f"{len(todo)} list movies without media")
    if a.dry_run or todo.empty:
        print(todo[["rank", "title", "year"]].to_string(index=False))
        return
    token = os.environ.get("LOAD_TOKEN") or sys.exit("LOAD_TOKEN is not set (.env or environment)")
    for fid, title, year in todo[["film_id", "title", "year"]].itertuples(index=False):
        tid = find_tmdb_id(title, int(year))
        if not tid:
            print(f"  {title} ({year}): not found on TMDB")
            continue
        item = call("build-item", {"kind": "movie", "sourceId": tid}, token)["item"]
        media, blurb, awards, colors = split(item)
        data["media"][fid] = media
        for name, v in (("blurbs", blurb), ("awards", awards), ("colors", colors)):
            if v is not None:
                data[name][fid] = v
        print(f"  {title} ({year}): {len(media['stills'])} stills, blurb {'yes' if blurb else 'no'}")
    for n, p in files.items():
        # each file keeps its writer's format (media.json is ASCII-escaped, colors.json sorted)
        p.write_text(json.dumps(data[n], indent=1, sort_keys=n == "colors", ensure_ascii=n == "media") + "\n")


if __name__ == "__main__":
    main()
