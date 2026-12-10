#!/usr/bin/env python3
"""Write movies/canon.csv: "canon" film lists used only to test the movie ranking, never to score it.

  nfr     National Film Registry (Library of Congress; ~925 culturally significant films, all eras)
  oscar   Academy Award for Best Picture nominees (winners and nominees)
  afi     AFI's 100 Years...100 Movies, 10th Anniversary Edition (2007)

A better formula ranks more of these films higher (scripts/tune_movies.py). From Wikipedia's wikitext.

    python3 scripts/canon_lists.py
"""

import csv
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from boxoffice_yearly import get  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "movies/canon.csv"
URL = "https://en.wikipedia.org/w/index.php?title={page}&action=raw"
PAGES = {
    "nfr": "National_Film_Registry",
    "oscar": "Academy_Award_for_Best_Picture",
    "afi": "AFI%27s_100_Years...100_Movies_(10th_Anniversary_Edition)",
}
TITLE = re.compile(r"''+\[\[([^\]|]+)(?:\|([^\]]+))?\]\]")
YEAR_CELL = re.compile(r"^\|\s*(?:align=\"center\"\s*\|)?\s*(\d{4})\s*$", re.M)
FILM_YEAR = re.compile(r"\[\[(\d{4}) in film")


def _title(m: re.Match) -> str:
    return (m.group(2) or re.sub(r"\s*\([^)]*\)$", "", m.group(1))).strip()


def parse_rows(wikitext: str) -> list[dict]:
    """NFR / AFI tables: each row has an italic linked title and a bare year cell."""
    out = []
    for table in re.findall(r"\{\|.*?\n\|\}", wikitext, re.S):
        for row in re.split(r"\n\|-", table):
            t = TITLE.search(row)
            y = YEAR_CELL.search(row)
            if t and y:
                out.append({"title": _title(t), "year": int(y.group(1))})
    return out


def parse_oscars(wikitext: str) -> list[dict]:
    """Best Picture tables: a '[[1994 in film|1994]]' header row, then one row per nominee."""
    out, year = [], None
    for table in re.findall(r"\{\|.*?\n\|\}", wikitext, re.S):
        if not FILM_YEAR.search(table):
            continue
        for row in re.split(r"\n\|-", table):
            fy = FILM_YEAR.search(row)
            if fy:
                year = int(fy.group(1))
            t = TITLE.search(row)
            if t and year:
                out.append({"title": _title(t), "year": year})
    return out


def main() -> None:
    OUT.parent.mkdir(exist_ok=True)
    with OUT.open("w", newline="") as f:
        w = csv.DictWriter(f, ["list", "title", "year"])
        w.writeheader()
        for name, page in PAGES.items():
            text = get(URL.format(page=page))
            rows = parse_oscars(text) if name == "oscar" else parse_rows(text)
            for r in rows:
                w.writerow({"list": name, **r})
            print(name, len(rows), file=sys.stderr)
            time.sleep(1)


if __name__ == "__main__":
    main()
