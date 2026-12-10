#!/usr/bin/env python3
"""Each year's top worldwide grossers, 1977 on, from Box Office Mojo's yearly worldwide charts.

The yearly chart lists release groups, so a re-release is its own row with a label in the title
("Titanic 2012 3D Release", "Jaws 2025 Re-release"): those are dropped, which leaves each film's original
run. Before 1998 the site's worldwide figures are really domestic-only (international is filled in for a
handful of films, e.g. Out of Africa outgrossing Back to the Future), so those years use domestic gross;
1998 on uses worldwide. The `basis` column says which. The top --per-year films of each year are kept.
Pre-1977 years come from scripts/wiki_boxoffice.py.
Writes movies/boxoffice_bom.csv.

    python3 scripts/boxoffice_yearly.py [--start 1977] [--end 2026] [--per-year 50]
"""

import argparse
import csv
import datetime as dt
import html
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "movies/boxoffice_bom.csv"
URL = "https://www.boxofficemojo.com/year/world/{year}/"
RERELEASE = re.compile(
    r"\s\d{4}\s+(?:re-?release|3d release|imax release|special edition|director's cut|restored|\d+\w* anniversary)",
    re.I,
)


def get(url: str) -> str:
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (movie-ranking-script)"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except (urllib.error.URLError, TimeoutError):
            time.sleep(min(5 * 2**attempt, 300))  # 503 = rate limited: back off
    raise RuntimeError(f"failed: {url}")


def money(s: str) -> int | None:
    s = s.replace("$", "").replace(",", "").strip()
    return int(s) if s.isdigit() else None


def is_rerelease(title: str) -> bool:
    return bool(RERELEASE.search(title))


def parse_year(page: str) -> list[dict]:
    """Chart rows in order: title, worldwide gross, domestic gross."""
    out = []
    for row in re.split(r"<tr[ >]", page)[1:]:
        m = re.search(r'/releasegroup/(gr\d+)/[^"]*">(.*?)</a>', row, re.S)
        if not m:
            continue
        cells = [
            html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        ]
        if len(cells) < 4:
            continue
        out.append(
            {
                "group_id": m.group(1),
                "title": re.sub(r"\s+Original Release$", "", html.unescape(m.group(2)).strip()),
                "gross": money(cells[2]),
                "domestic": money(cells[3]),
            }
        )
    return out


WORLDWIDE_FROM = 1998


def top_originals(rows: list[dict], n: int, year: int) -> list[dict]:
    basis = "worldwide" if year >= WORLDWIDE_FROM else "domestic"
    keep = [r for r in rows if not is_rerelease(r["title"])]
    if basis == "domestic":
        keep = [{**r, "gross": r["domestic"]} for r in keep]
    keep = sorted((r for r in keep if r["gross"]), key=lambda r: -r["gross"])
    return [{**r, "year_rank": i, "basis": basis} for i, r in enumerate(keep[:n], 1)]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", type=int, default=1977)
    ap.add_argument("--end", type=int, default=dt.date.today().year)
    ap.add_argument("--per-year", type=int, default=50)
    ap.add_argument("--delay", type=float, default=1.5)
    a = ap.parse_args()
    OUT.parent.mkdir(exist_ok=True)
    with OUT.open("w", newline="") as f:
        w = csv.DictWriter(f, ["year", "year_rank", "group_id", "title", "gross", "domestic", "basis"])
        w.writeheader()
        for y in range(a.start, a.end + 1):
            rows = top_originals(parse_year(get(URL.format(year=y))), a.per_year, y)
            for r in rows:
                w.writerow({"year": y, **r})
            print(y, len(rows), file=sys.stderr)
            time.sleep(a.delay)


if __name__ == "__main__":
    main()
