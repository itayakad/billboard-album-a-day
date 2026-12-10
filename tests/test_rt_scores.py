import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import rt_scores  # noqa: E402


def test_rt_build_counts_reviews_and_drops_unreleased():
    movies = pd.DataFrame(
        {"id": ["a", "b", "c"], "title": ["A", "B", "C"], "releaseDateTheaters": ["1997-12-19", None, "2001-01-01"],
         "tomatoMeter": [88, 50, None], "audienceScore": [69, 50, 70]}
    )  # fmt: skip
    out = rt_scores.build(movies, pd.Series(["a", "a", "c"]))
    assert list(out["rt_id"]) == ["a", "c"] and list(out["year"]) == [1997, 2001]
    assert list(out["critic_n"]) == [2, 1] and out["critic"].isna().tolist() == [False, True]
