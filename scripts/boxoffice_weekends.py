#!/usr/bin/env python3
"""The raw weekend box office chart, every weekend from 1982 (the first year Mojo has complete) to now: the movie
version of billboard-200-1967-2026.csv. Each year's list of weekends (/weekend/by-year/<year>/), then one page per
weekend (/weekend/<year>W<nn>/), every film on it.

Writes movies/boxoffice_weekends.csv: weekend (the Friday, YYYY-MM-DD), rank, release_id (Mojo's rl… id for that
release; a re-release has its own), title, weeks (weekends since it opened). Pages are cached in movies/.bom_cache/
(~4 s between requests, backing off when Mojo says no), so a run can stop and resume. Mojo refuses cloud
machines: run this locally. scripts/movie_chart_history.py then turns it into each movie's chart run.

    python3 scripts/boxoffice_weekends.py [--start 1982] [--end 2026]
"""

import argparse
import csv
import datetime as dt
import html
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "movies" / "boxoffice_weekends.csv"
CACHE = ROOT / "movies" / ".bom_cache"
# Weekends Mojo has no chart for, entered by hand from The Numbers (Christmas and New Year's 1983); release_id is
# the film's Mojo release, or manual-<title> for a film Mojo never lists that season
MANUAL = ROOT / "movies" / "boxoffice_manual.csv"
BASE = "https://www.boxofficemojo.com"
# Mojo's weekend charts go back to 1977 (/weekend/by-year/1977/), but 1977-81 have only the #1 film on scattered
# weekends; from 1982 every weekend is there (the top ~15-20 films until 1998, ~60 in 1999-2001, the whole chart
# from 2002)
FIRST_YEAR = 1982
DELAY = 4.0  # seconds between requests
FIELDS = ["weekend", "rank", "release_id", "title", "weeks"]
MONTHS = {m: i for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August",
                                      "September", "October", "November", "December"], 1)}  # fmt: skip


_last = 0.0


def get(url: str, cache: Path = CACHE) -> str:
    """A Mojo page, from the disk cache when we have it; ~DELAY s between requests, backing off when refused."""
    f = cache / (re.sub(r"[^\w]+", "_", url.removeprefix(BASE)).strip("_") + ".html")
    if f.exists():
        return f.read_text()
    global _last
    for attempt in range(6):
        time.sleep(max(0.0, _last + DELAY - time.time()))
        _last = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (movie-ranking-script)"})
            with urllib.request.urlopen(req, timeout=30) as r:
                page = r.read().decode("utf-8", "replace")
            cache.mkdir(parents=True, exist_ok=True)
            f.write_text(page)
            return page
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return ""
            time.sleep(min(5 * 2**attempt, 300))
        except (urllib.error.URLError, TimeoutError):
            time.sleep(min(5 * 2**attempt, 300))
    raise RuntimeError(f"failed: {url}")


def weekend_friday(page: str) -> dt.date | None:
    """The weekend's first day from its heading ("January 1-3, 1982"; "December 31-January 2, 1983")."""
    m = re.search(
        r"\b(" + "|".join(MONTHS) + r") (\d{1,2})\s*-\s*(?:(" + "|".join(MONTHS) + r") )?\d{1,2}, (\d{4})", page
    )
    if not m:
        return None
    month, day, end_month, year = MONTHS[m.group(1)], int(m.group(2)), m.group(3), int(m.group(4))
    if end_month and MONTHS[end_month] < month:  # runs into the new year: the year shown is the end's
        year -= 1
    return dt.date(year, month, day)


def parse_weekend(page: str) -> list[dict]:
    """Every film on a weekend page: rank, release id, title, weeks out."""
    out = []
    for row in re.split(r"<tr[ >]", page)[1:]:
        rl = re.search(r'href="/release/(rl\d+)/', row)
        cells = [
            html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        ]
        if not rl or len(cells) < 10 or not cells[0].isdigit():
            continue
        out.append(
            {
                "rank": int(cells[0]),
                "release_id": rl.group(1),
                "title": cells[2],
                "weeks": int(cells[9]) if cells[9].isdigit() else None,
            }
        )
    return out


def dedupe(rows: list[dict]) -> list[dict]:
    """One row per weekend and release (two page ids can be the same weekend), sorted by weekend and rank."""
    seen = {(r["weekend"], r["release_id"]): r for r in rows}
    return sorted(seen.values(), key=lambda r: (r["weekend"], r["rank"]))


def year_weekends(page: str) -> list[str]:
    """The weekend ids (<year>W<nn>) a year's by-year page links to, in order."""
    return sorted(set(re.findall(r'href="/weekend/(\d{4}W\d{2})/', page)))


def occasions(page: str, wk: str) -> list[str]:
    """Holiday versions of a weekend (/weekend/<wk>/occasion/<name>/) that its page links to. On some holiday
    weekends Mojo lists the films only there, and the regular page is empty."""
    return sorted(set(re.findall(rf'"/weekend/{wk}/occasion/([a-z0-9_]+)/', page)))


def manual(path: Path) -> list[dict]:
    """Hand-entered weekend rows (MANUAL), in the scraper's row shape; [] if the file is missing."""
    if not path.exists():
        return []
    with path.open() as f:
        return [
            {**r, "rank": int(r["rank"]), "weeks": int(r["weeks"]) if r["weeks"] else None} for r in csv.DictReader(f)
        ]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--start", type=int, default=FIRST_YEAR)
    ap.add_argument("--end", type=int, default=dt.date.today().year)
    a = ap.parse_args()
    rows, today = [], dt.date.today()
    ids = []
    for year in range(a.start, a.end + 1):
        listed = year_weekends(get(f"{BASE}/weekend/by-year/{year}/"))
        ids += [w for w in listed if w.startswith(str(year))]
    for wk in ids:
        try:
            page = get(f"{BASE}/weekend/{wk}/")
        except RuntimeError:  # gave up after retries (e.g. a weekend that hasn't happened): rerun to retry
            print(f"{wk}: failed, skipped", flush=True)
            continue
        friday = weekend_friday(page) if page else None
        if not friday or friday > today:
            continue
        films = parse_weekend(page)
        for occ in occasions(page, wk) if not films else []:
            films = parse_weekend(get(f"{BASE}/weekend/{wk}/occasion/{occ}/"))
            if films:
                break
        rows += [{"weekend": friday.isoformat(), **f} for f in films]
        print(f"{wk} {friday}: {len(films)} films", flush=True)
    rows = dedupe(rows + manual(MANUAL))
    with OUT.open("w", newline="") as f:
        w = csv.DictWriter(f, FIELDS)
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} rows, {len({r['weekend'] for r in rows})} weekends -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
