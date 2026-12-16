#!/usr/bin/env python3
"""Each movie's weekend box office run for the chart panel, from the raw weekend chart (boxoffice_weekends.py):
the movie version of chart_history.py.

Albums get their id from the Billboard rows themselves; movies come from other lists, so each ranked film
(movies/rankings.csv) is matched to its Mojo release: same normalized title (rank_movies.norm_title), opening
within a year of the film's year, the earliest such release (a re-release opens years later under the same
title). movies/release_overrides.json ({film_id: "rl…" or null}) fixes a wrong or missing match.

A run starts at the first weekend in the top DEPTH (so a platform release doesn't open with an empty stretch)
and ends at the last; weekends below DEPTH are gaps (null). `from`/`to` are weekend Fridays and `weeks` each
point's weekend in weeks after `from`. Writes movies/chart_runs.json for the catalogue (merged into
movies.json by build_movie_data.py); sync_supabase.py loads every ranked film's weekends as movie_weeks, which
the build-item function reads for Fan Pick movies (supabase/functions/_shared/boxoffice.ts, the same run).

    python3 scripts/movie_chart_history.py
"""

import datetime as dt
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from rank_movies import norm_title  # noqa: E402

MOVIES = ROOT / "movies"
WEEKENDS = MOVIES / "boxoffice_weekends.csv"
OVERRIDES = MOVIES / "release_overrides.json"
OUT = MOVIES / "chart_runs.json"
DEPTH = 50  # ranks plotted (web/src/lib/sparkline.ts MOVIE_MAX_RANK, _shared/boxoffice.ts DEPTH)
# Mojo files a re-release under the original release, so the run ends at the first stretch of more than this many
# weekends out of the top DEPTH: a re-release years later isn't part of it (_shared/boxoffice.ts GAP_WEEKS)
GAP_WEEKS = 8


def friday(weekend: pd.Series) -> pd.Series:
    """Each weekend's Friday: holiday weekends on Mojo can start on a Wednesday or Thursday, and a run steps
    exactly a week at a time."""
    d = pd.to_datetime(weekend)
    return d + pd.to_timedelta((4 - d.dt.weekday) % 7, unit="D")


def releases(weekends: pd.DataFrame) -> pd.DataFrame:
    """One row per Mojo release: release_id, its normalized title and the year it opened."""
    w = weekends.assign(weekend=friday(weekends["weekend"]))
    first = w.sort_values("weekend").drop_duplicates("release_id")
    # opened `weeks - 1` weekends before its first row (films already out when the data starts in 1982)
    opened = first["weekend"] - pd.to_timedelta((first["weeks"].fillna(1) - 1) * 7, unit="D")
    return pd.DataFrame(
        {"release_id": first["release_id"], "norm": norm_title(first["title"]), "opened": opened.dt.year}
    )


def match_releases(films: pd.DataFrame, weekends: pd.DataFrame, overrides: dict | None = None) -> dict[str, str]:
    """film_id -> release_id for the films (film_id, title, year) found on the weekend chart."""
    rel = releases(weekends)
    by_title = {n: g for n, g in rel.groupby("norm")}
    out = {}
    for fid, title, year in films[["film_id", "title", "year"]].itertuples(index=False):
        g = by_title.get(norm_title(pd.Series([title])).iloc[0])
        if g is None:
            continue
        near = g[(g["opened"] - int(year)).abs() <= 1]
        if len(near):
            out[fid] = near.sort_values("opened").iloc[0]["release_id"]
    for fid, rl in (overrides or {}).items():
        if rl:
            out[fid] = rl
        else:
            out.pop(fid, None)
    return out


def movie_weeks(matches: dict[str, str], weekends: pd.DataFrame) -> pd.DataFrame:
    """film_id, week (the weekend's Friday), rank: every weekend of each matched film."""
    to_film = pd.Series({rl: fid for fid, rl in matches.items()}, dtype=object)
    w = weekends[weekends["release_id"].isin(to_film.index)]
    week = friday(w["weekend"]).dt.strftime("%Y-%m-%d")
    return pd.DataFrame({"film_id": w["release_id"].map(to_film), "week": week, "rank": w["rank"].astype(int)})


def run(weeks: list[tuple[str, int]], depth: int = DEPTH) -> dict | None:
    """The chart run from (weekend Friday, rank) pairs: first to last weekend in the top `depth`, a null for
    each weekend between them that is below it or missing. It ends before the first gap of more than GAP_WEEKS
    weekends (a later re-release)."""
    top = {dt.date.fromisoformat(w): r for w, r in weeks if r <= depth}
    if not top:
        return None
    days = sorted(top)
    lo = hi = days[0]
    for d in days[1:]:
        if (d - hi).days // 7 > GAP_WEEKS:
            break
        hi = d
    points = [top.get(lo + dt.timedelta(weeks=i)) for i in range((hi - lo).days // 7 + 1)]
    return {
        "from": lo.isoformat(),
        "to": hi.isoformat(),
        "points": points,
        "weeks": [i if p is not None else None for i, p in enumerate(points)],
    }


def runs(weeks: pd.DataFrame) -> dict[str, dict]:
    """film_id -> chart run, for the films in `weeks` (movie_weeks) that reached the top DEPTH."""
    out = {}
    for fid, g in weeks.groupby("film_id"):
        r = run(list(zip(g["week"], g["rank"], strict=True)))
        if r:
            out[fid] = r
    return out


def main() -> None:
    weekends = pd.read_csv(WEEKENDS)
    overrides = json.loads(OVERRIDES.read_text()) if OVERRIDES.exists() else {}
    cat = pd.read_csv(MOVIES / "catalogue.csv")
    matches = match_releases(cat, weekends, overrides)
    charts = runs(movie_weeks(matches, weekends))
    OUT.write_text(json.dumps(dict(sorted(charts.items())), indent=1) + "\n")
    recent = cat[cat["year"] >= 1982]
    print(f"{len(matches)} of {len(recent)} catalogue films since 1982 matched; {len(charts)} chart runs -> {OUT.name}")
    for t, y in recent[~recent["film_id"].isin(matches)][["title", "year"]].values:
        print(f"  unmatched: {t} ({y})")


if __name__ == "__main__":
    main()
