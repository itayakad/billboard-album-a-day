import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import tune_movies as tm  # noqa: E402


def test_era_auc_compares_within_era_only():
    score = np.array([10.0, 9.0, 1.0, 0.0])
    era = np.array(["old", "old", "new", "new"])
    # canon films top their own eras -> 1.0, even though the "new" canon film scores below every old film
    assert tm.era_auc(score, np.array([True, False, True, False]), era) == 1.0
    assert tm.era_auc(score, np.array([False, True, False, True]), era) == 0.0
    assert np.isnan(tm.era_auc(score, np.array([False] * 4), era))


def test_grid_sums_to_one():
    g = list(tm.grid(3, step=0.5))
    assert len(g) == 6 and all(w.sum() == pytest.approx(1) for w in g)


def test_canon_labels():
    films = pd.DataFrame({"title": ["The Godfather", "Jaws", "Up"], "year": [1972, 1975, 2009]},
                         index=["a", "b", "c"]).rename_axis("film_id")  # fmt: skip
    canon = pd.DataFrame({"list": ["afi", "nfr", "nfr"], "title": ["Godfather", "Jaws", "Up"],
                          "year": [1972, 1975, 1990]})  # fmt: skip
    lab = tm.canon_labels(films, canon)
    assert lab.to_dict("list") == {"afi": [True, False, False], "nfr": [False, True, False]}
