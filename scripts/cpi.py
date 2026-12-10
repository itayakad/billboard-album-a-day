#!/usr/bin/env python3
"""Write movies/cpi.csv: US CPI-U (not seasonally adjusted) averaged by year, from FRED series CPIAUCNS.

python3 scripts/cpi.py
"""

import io
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "movies/cpi.csv"
URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCNS"


def yearly(monthly: pd.DataFrame) -> pd.DataFrame:
    d = monthly.rename(columns={monthly.columns[0]: "date", monthly.columns[1]: "cpi"})
    d["year"] = d["date"].astype(str).str[:4].astype(int)
    return d.groupby("year", as_index=False)["cpi"].mean().round(3)


def main() -> None:
    with urllib.request.urlopen(URL, timeout=30) as r:
        monthly = pd.read_csv(io.StringIO(r.read().decode()))
    OUT.parent.mkdir(exist_ok=True)
    yearly(monthly).to_csv(OUT, index=False)
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
