import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import imdb_scores  # noqa: E402


def test_build_keeps_rated_feature_films():
    basics = pd.DataFrame({"tconst": ["tt1", "tt2", "tt3", "tt4"], "titleType": ["movie", "tvSeries", "movie", "movie"],
                           "primaryTitle": ["A", "B", "C", "D"], "originalTitle": ["A", "B", "C", "D"],
                           "startYear": ["1999", "2000", "\\N", "2001"]})  # fmt: skip
    ratings = pd.DataFrame({"tconst": ["tt1", "tt2", "tt3", "tt4"], "averageRating": [8.0, 9.0, 7.0, 6.0],
                            "numVotes": [5000, 9000, 9000, 10]})  # fmt: skip
    out = imdb_scores.build(basics, ratings, min_votes=1000)
    assert list(out["imdb_id"]) == ["tt1"] and out["year"].tolist() == [1999]
