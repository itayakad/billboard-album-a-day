#!/usr/bin/env python3
"""Pre-1977 box office from Wikipedia's "<year> in film" pages: the highest-grossing films table.

Box Office Mojo's yearly lists start in 1977. Before that, each year's Wikipedia page has a top-10-ish table
of domestic rentals or gross (sources vary by year). Units differ between years, which is fine: rank_movies
only compares a film with others of its own era. Writes movies/boxoffice_wiki.csv.

    python3 scripts/wiki_boxoffice.py [--start 1930] [--end 1976]
"""

import argparse
import csv
import re
import sys
import time
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from boxoffice_yearly import get  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "movies/boxoffice_wiki.csv"
URL = "https://en.wikipedia.org/w/index.php?title={title}&action=raw"
MONEY_HDR = re.compile(r"rental|gross|revenue|box office|earn", re.I)


def money(cell: str) -> int | None:
    """'$72,000,000<ref…>' / '$7.5 million' / '{{US$|4.2 million}}' -> dollars."""
    cell = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", cell, flags=re.S)
    m = re.search(r"\$\s*\|?\s*([\d,.]+)\s*(million|billion)?", cell, re.I) or re.search(
        r"([\d][\d,.]*)\s*(million|billion)", cell, re.I
    )
    if not m:
        return None
    num = float(m.group(1).replace(",", "").rstrip("."))
    mult = {"million": 1e6, "billion": 1e9}.get((m.group(2) or "").lower(), 1)
    return int(num * mult)


def title_of(cell: str) -> str | None:
    """The film title: the first [[link|label]] (label wins) inside the cell, else italic text."""
    link = re.search(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]", cell)
    if link:
        return (link.group(2) or link.group(1)).strip().strip("'")
    ital = re.search(r"''+([^']+)''+", cell)
    t = ital.group(1).strip() if ital else None
    return None if t is None or t.isdigit() else t  # a bold rank like '''1''' is not a title


def parse_table(wikitext: str) -> list[dict]:
    """Rows of the first wikitable whose header has a money column: rank order, title, gross."""
    for table in re.findall(r"\{\|.*?\n\|\}", wikitext, re.S):
        rows = [r for r in re.split(r"\n\|-[^\n]*", table)[1:] if r.strip()]
        if not rows:
            continue
        header = [h for h in re.split(r"!!|\n!|^!", rows[0].strip()) if h.strip()]
        if not any(MONEY_HDR.search(h) for h in header):
            continue
        money_col = next(i for i, h in enumerate(header) if MONEY_HDR.search(h))
        out = []
        for r in rows[1:]:
            r = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", r, flags=re.S)  # citations contain | and ''
            cells = [c for c in re.split(r"\|\||\n[|!]", "\n" + r.strip()) if c.strip()]
            cells = [re.sub(r'^\s*(?:style|align|scope)="[^"]*"\s*\|', "", c).strip() for c in cells]
            if len(cells) <= money_col:
                continue
            title = next((t for c in cells[:money_col] if (t := title_of(c))), None)
            gross = money(cells[money_col])
            if title and gross:
                out.append({"year_rank": len(out) + 1, "title": title, "gross": gross})
        if out:
            return out
    return []


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", type=int, default=1930)
    ap.add_argument("--end", type=int, default=1976)
    a = ap.parse_args()
    OUT.parent.mkdir(exist_ok=True)
    with OUT.open("w", newline="") as f:
        w = csv.DictWriter(f, ["year", "year_rank", "title", "gross"])
        w.writeheader()
        for y in range(a.start, a.end + 1):
            rows = parse_table(get(URL.format(title=urllib.parse.quote(f"{y}_in_film"))))
            for r in rows:
                w.writerow({"year": y, **r})
            print(y, len(rows), file=sys.stderr)
            time.sleep(0.5)


if __name__ == "__main__":
    main()
