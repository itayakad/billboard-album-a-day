#!/usr/bin/env python3
"""Write movies/imdb.csv from IMDb's official free datasets (https://datasets.imdbws.com/).

Feature films with at least --min-votes votes: IMDb id, title, original title, year, genres, rating, vote
count. Genres let rank_movies exclude documentaries (concert and event films).
Vote count is a staying-power signal (how many people still rate a film); rank_movies matches films on
title + year.

    curl -O https://datasets.imdbws.com/title.basics.tsv.gz -O https://datasets.imdbws.com/title.ratings.tsv.gz
    python3 scripts/imdb_scores.py <folder with both files>
"""

import argparse
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "movies/imdb.csv"


def build(basics: pd.DataFrame, ratings: pd.DataFrame, min_votes: int = 1000) -> pd.DataFrame:
    b = basics[(basics["titleType"] == "movie") & (basics["startYear"] != "\\N")]
    m = b.merge(ratings, on="tconst")
    m = m[m["numVotes"] >= min_votes]
    return pd.DataFrame(
        {
            "imdb_id": m["tconst"],
            "title": m["primaryTitle"],
            "original_title": m["originalTitle"],
            "year": m["startYear"].astype(int),
            "genres": m["genres"] if "genres" in m else "",
            "imdb_rating": m["averageRating"],
            "imdb_votes": m["numVotes"],
        }
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", type=Path)
    ap.add_argument("--min-votes", type=int, default=1000)
    a = ap.parse_args()
    cols = ["tconst", "titleType", "primaryTitle", "originalTitle", "startYear", "genres"]
    basics = pd.read_csv(a.folder / "title.basics.tsv.gz", sep="\t", usecols=cols, quoting=3, dtype=str)
    ratings = pd.read_csv(a.folder / "title.ratings.tsv.gz", sep="\t")
    out = build(basics, ratings, a.min_votes)
    OUT.parent.mkdir(exist_ok=True)
    out.to_csv(OUT, index=False)
    print(f"{len(out)} films -> {OUT}")


if __name__ == "__main__":
    main()
