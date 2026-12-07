#!/usr/bin/env python3
"""Set each album's `chart` in collection.json: its Billboard 200 run for the sparkline on the album's third
info panel (web/src/components/ChartRun.tsx).

    {"from": "1981-09-12", "to": "1983-01-08", "points": [12, 1, 1, 3, ..., null, 150], "weeks": [0, 1, 2, ...]}

Only weeks on the chart are plotted, so a 50-year career isn't mostly empty space: each stint on the chart
(no gap longer than GAP_WEEKS) is a stretch of points, and a null between stints marks a re-entry. Runs
longer than POINTS weeks are shrunk, every stint keeping its share; each point is the best (lowest)
position in its slice of weeks, and `weeks` holds that week (in weeks after `from`; the chart dates the week
by its Saturday) so the app can show it when the chart is tapped.

    python3 scripts/chart_history.py
"""

import hashlib
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from rank_albums import MISSING_WEEK, normalize  # noqa: E402

sys.path.insert(0, str(ROOT / "scripts"))
import album_data  # noqa: E402

CSV = ROOT / "billboard-200-1967-2026.csv"
POINTS = 80
GAP_WEEKS = 4


def weekly(df: pd.DataFrame) -> dict[str, pd.Series]:
    """Album id -> its position by chart week (sorted by week)."""
    df = df.copy()
    df["chart_week"] = pd.to_datetime(df["chart_week"])
    df = df[df["chart_week"] != MISSING_WEEK]
    key = normalize(df["title"]) + "|" + normalize(df["performer"])
    df["id"] = key.map(lambda k: hashlib.sha1(k.encode()).hexdigest()[:10])
    df["rank"] = df["current_week"].astype(int)
    return {i: g.groupby("chart_week")["rank"].min().sort_index() for i, g in df.groupby("id")}


def stints(ranks: pd.Series, gap: int = GAP_WEEKS) -> list[list[tuple[int, int]]]:
    """Split a weekly series into stretches on the chart, breaking where it was off for more than `gap` weeks.
    Each entry is (weeks since the first chart week, rank)."""
    out: list[list[tuple[int, int]]] = []
    start, prev = ranks.index[0], None
    for week, rank in ranks.items():
        if prev is None or (week - prev).days // 7 > gap:
            out.append([])
        out[-1].append(((week - start).days // 7, int(rank)))
        prev = week
    return out


def shrink(weeks: list[tuple[int, int]], n: int) -> list[tuple[int, int]]:
    """`weeks` cut into `n` equal slices, the best-ranked week of each."""
    if len(weeks) <= n:
        return weeks
    m = len(weeks)
    return [min(weeks[i * m // n : max((i + 1) * m // n, i * m // n + 1)], key=lambda w: w[1]) for i in range(n)]


def run(ranks: pd.Series, points: int = POINTS) -> dict:
    """{from, to, points: ranks (null between stints), weeks: each point's week, in weeks after `from`}."""
    parts = stints(ranks)
    total = sum(len(p) for p in parts)
    room = max(points - (len(parts) - 1), len(parts))  # the nulls between stints take points too
    out: list = []
    for p in parts:
        if out:
            out.append(None)
        out += shrink(p, max(1, round(len(p) * room / total)) if total > room else len(p))
    start, end = ranks.index[0], ranks.index[-1]
    return {
        "from": start.strftime("%Y-%m-%d"),
        "to": end.strftime("%Y-%m-%d"),
        "points": [w[1] if w else None for w in out],
        "weeks": [w[0] if w else None for w in out],
    }


def main(csv: Path = CSV, path: Path | None = None):
    series = weekly(pd.read_csv(csv))
    albums = album_data.load(path)
    fields = {a["id"]: {"chart": run(series[a["id"]])} for a in albums if a["id"] in series}
    album_data.set_fields(fields, path)
    print(f"chart runs for {len(fields)} of {len(albums)} albums")


if __name__ == "__main__":
    main()
