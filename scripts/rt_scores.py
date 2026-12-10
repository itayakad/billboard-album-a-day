#!/usr/bin/env python3
"""Build movies/rt_scores.csv from the Kaggle "Massive Rotten Tomatoes Movies & Reviews" dataset.

One row per RT movie with a theatrical release: id, title, year, critic score (Tomatometer), audience score
(Popcornmeter), and critic review count (counted from the reviews file). The dataset ends mid-2023.

    python3 -c "import kagglehub; print(kagglehub.dataset_download(
        'andrezaza/clapper-massive-rotten-tomatoes-movies-and-reviews'))"
    python3 scripts/rt_scores.py <that path>
"""

import argparse
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "movies/rt_scores.csv"


def build(movies: pd.DataFrame, review_ids: pd.Series) -> pd.DataFrame:
    m = movies[movies["releaseDateTheaters"].notna()].copy()
    m["year"] = m["releaseDateTheaters"].astype(str).str[:4].astype(int)
    counts = review_ids.value_counts()
    m["critic_n"] = m["id"].map(counts).fillna(0).astype(int)
    m = m.rename(columns={"id": "rt_id", "tomatoMeter": "critic", "audienceScore": "audience"})
    m = m.dropna(subset=["critic", "audience"], how="all")
    return m[["rt_id", "title", "year", "critic", "critic_n", "audience"]].drop_duplicates("rt_id")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("dataset", type=Path, help="folder with rotten_tomatoes_movies.csv and ..._movie_reviews.csv")
    a = ap.parse_args()
    movies = pd.read_csv(a.dataset / "rotten_tomatoes_movies.csv")
    reviews = pd.read_csv(a.dataset / "rotten_tomatoes_movie_reviews.csv", usecols=["id"])["id"]
    OUT.parent.mkdir(exist_ok=True)
    out = build(movies, reviews)
    out.to_csv(OUT, index=False)
    print(f"{len(out)} movies -> {OUT}")


if __name__ == "__main__":
    main()
