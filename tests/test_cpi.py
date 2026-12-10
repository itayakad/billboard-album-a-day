import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import cpi  # noqa: E402


def test_cpi_yearly_average():
    m = pd.DataFrame({"observation_date": ["2020-01-01", "2020-02-01", "2021-01-01"], "CPIAUCNS": [1.0, 3.0, 5.0]})
    assert cpi.yearly(m).to_dict("list") == {"year": [2020, 2021], "cpi": [2.0, 5.0]}
