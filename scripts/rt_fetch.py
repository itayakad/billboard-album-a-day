#!/usr/bin/env python3
"""Fetch Rotten Tomatoes scores for box-office films the Kaggle RT dataset doesn't cover.

The dataset (scripts/rt_scores.py) stops in mid-2023, skips some big films (Finding Nemo, The Avengers) and
spells some titles differently. For every film in the box office tables that rank_movies.match_rt can't match,
this searches RT for the title, takes the result released within a year of the film, and reads its page.
Results are keyed by film_id in movies/rt_fetched.csv (appended; films already there are skipped).

    python3 scripts/rt_fetch.py [--delay 2]
"""

import argparse
import csv
import html
import json
import re
import sys
import time
import urllib.parse
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))
from boxoffice_yearly import get  # noqa: E402

from rank_movies import load_films, match_imdb, match_rt, norm_title  # noqa: E402

MOVIES = ROOT / "movies"
OUT = MOVIES / "rt_fetched.csv"
OVERRIDES = MOVIES / "rt_overrides.json"  # film_id -> RT slug, for films the search picks wrongly
FIELDS = ["film_id", "rt_id", "rt_title", "critic", "critic_n", "audience", "audience_n"]
SEARCH = "https://www.rottentomatoes.com/search?search={q}"
PAGE = "https://www.rottentomatoes.com/m/{slug}"


def parse_search(page: str) -> list[dict]:
    """Movie results: slug, title, release year."""
    out = []
    for block in page.split("<search-page-media-row")[1:]:
        year = re.search(r'release-year="(\d{4})"', block)
        link = re.search(r'href="https://www\.rottentomatoes\.com/m/([^"/]+)"', block)
        alt = re.search(r'alt="([^"]*)"', block)
        if year and link:
            out.append({"slug": link.group(1), "title": html.unescape(alt.group(1)) if alt else "",
                        "year": int(year.group(1))})  # fmt: skip
    return out


def pick(results: list[dict], title: str, year: int) -> dict | None:
    """Within a year of the release: an exact (normalized) title first, else the first such result."""
    near = [r for r in results if abs(r["year"] - year) <= 1]
    if not near:
        return None
    key = norm_title(pd.Series([title]))[0]
    exact = [r for r in near if norm_title(pd.Series([r["title"]]))[0] == key]
    return (exact or near)[0]


def _count(s: str | None) -> int | None:
    digits = re.sub(r"\D", "", s or "")
    return int(digits) if digits else None


def parse_movie(page: str) -> dict:
    """Critic %, critic review count, audience %, audience rating count (banded, e.g. 250,000+)."""
    out = {"critic": None, "critic_n": None, "audience": None, "audience_n": None}
    for key, score, n, count_key in (
        ("criticsScore", "critic", "critic_n", "reviewCount"),
        ("audienceScore", "audience", "audience_n", "bandedRatingCount"),
    ):
        # pages can carry an empty placeholder block before the real one: take the first with a score
        blocks = [json.loads(b) for b in re.findall(rf'"{key}":(\{{[^}}]*\}})', page)]
        d = next((b for b in blocks if b.get("scorePercent")), None)
        if not d:
            continue
        out[score] = _count(d.get("scorePercent"))
        c = d.get(count_key)
        out[n] = c if isinstance(c, int) else _count(c)
    return out


def worth_fetching(films: pd.DataFrame, min_votes: int, min_rating: float) -> pd.Series:
    """Films whose RT score could matter: well known (IMDb votes) or well rated. The rest rank low whatever RT
    says, and a missing RT score counts as average. Films with no IMDb data are kept (nothing else to go on)."""
    votes, rating = films.get("imdb_votes"), films.get("imdb_rating")
    if votes is None or rating is None:
        return pd.Series(True, index=films.index)
    return votes.isna() | (votes >= min_votes) | (rating >= min_rating)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--delay", type=float, default=2.0)
    ap.add_argument("--min-votes", type=int, default=50_000, help="only films with this many IMDb votes...")
    ap.add_argument("--min-rating", type=float, default=7.0, help="...or this IMDb rating")
    ap.add_argument("--top", type=int, help="only films in the top N of movies/rankings.csv")
    a = ap.parse_args()
    films = load_films()
    if (MOVIES / "imdb.csv").exists():
        films = match_imdb(films, pd.read_csv(MOVIES / "imdb.csv"))
    matched = match_rt(films, pd.read_csv(MOVIES / "rt_scores.csv"))
    todo = matched[matched["critic"].isna() & matched["audience"].isna()]
    todo = todo[worth_fetching(todo, a.min_votes, a.min_rating)]
    if a.top:
        todo = todo[todo.index.isin(pd.read_csv(MOVIES / "rankings.csv").head(a.top)["film_id"])]
    overrides = json.loads(OVERRIDES.read_text()) if OVERRIDES.exists() else {}
    done = pd.read_csv(OUT) if OUT.exists() else pd.DataFrame(columns=FIELDS)
    scored = done[done["critic"].notna() | done["audience"].notna()]
    # retry films with no score yet; redo any whose slug an override changes
    have = {tt for tt, slug in zip(scored["film_id"], scored["rt_id"], strict=True) if overrides.get(tt, slug) == slug}
    todo = todo[~todo.index.isin(have)]
    print(f"{len(todo)} films to look up", file=sys.stderr)
    new = not OUT.exists()
    with OUT.open("a", newline="") as f:
        w = csv.DictWriter(f, FIELDS)
        if new:
            w.writeheader()
        for i, (tt, film) in enumerate(todo.iterrows(), 1):
            row = {"film_id": tt}
            try:
                if tt in overrides:
                    hit = {"slug": overrides[tt], "title": film["title"]}
                else:
                    results = parse_search(get(SEARCH.format(q=urllib.parse.quote(film["title"]))))
                    hit = pick(results, film["title"], int(film["year"]))
                    time.sleep(a.delay)
                if hit:
                    row |= {"rt_id": hit["slug"], "rt_title": hit["title"]}
                    row |= parse_movie(get(PAGE.format(slug=hit["slug"])))
                    time.sleep(a.delay)
            except RuntimeError as e:
                print(f"skipped {film['title']}: {e}", file=sys.stderr)
                continue
            w.writerow(row)
            f.flush()
            print(f"{i}/{len(todo)} {film['title']} -> {row.get('rt_id')}", file=sys.stderr)


if __name__ == "__main__":
    main()
