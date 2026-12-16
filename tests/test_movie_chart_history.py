import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import movie_chart_history as mch  # noqa: E402

# Endgame: opens #1, drops to #60, back to #40; a 2026 re-release with the same title; another film.
WEEKENDS = pd.DataFrame(
    [
        ("2019-04-26", 1, "rl1", "Avengers: Endgame", 1),
        ("2019-05-03", 60, "rl1", "Avengers: Endgame", 2),
        ("2019-05-10", 40, "rl1", "Avengers: Endgame", 3),
        ("2019-05-17", 70, "rl1", "Avengers: Endgame", 4),
        ("2026-01-02", 9, "rl9", "Avengers: Endgame", 1),
        ("1982-01-01", 3, "rl5", "The Shining", 30),  # already out when the data starts
        ("2019-04-26", 2, "rl2", "Captain Marvel", 8),
    ],
    columns=["weekend", "rank", "release_id", "title", "weeks"],
)
FILMS = pd.DataFrame(
    {
        "film_id": ["e", "s", "m", "x"],
        "title": ["Avengers: Endgame", "Shining", "Captain Marvel", "Nowhere"],
        "year": [2019, 1981, 2019, 2019],
    }
)


def test_matches_each_film_to_its_original_release():
    assert mch.match_releases(FILMS, WEEKENDS) == {"e": "rl1", "s": "rl5", "m": "rl2"}
    # overrides fix a match or drop one
    assert mch.match_releases(FILMS, WEEKENDS, {"e": "rl9", "m": None}) == {"e": "rl9", "s": "rl5"}


def test_opening_year_counts_back_from_the_weeks_out():
    rel = mch.releases(WEEKENDS).set_index("release_id")
    assert rel.loc["rl5", "opened"] == 1981 and rel.loc["rl9", "opened"] == 2026
    assert rel.loc["rl1", "norm"] == "avengers endgame"


def test_movie_weeks_and_the_run():
    weeks = mch.movie_weeks({"e": "rl1"}, WEEKENDS)
    assert weeks.values.tolist() == [
        ["e", "2019-04-26", 1],
        ["e", "2019-05-03", 60],
        ["e", "2019-05-10", 40],
        ["e", "2019-05-17", 70],
    ]
    assert mch.runs(weeks) == {
        "e": {"from": "2019-04-26", "to": "2019-05-10", "points": [1, None, 40], "weeks": [0, None, 2]}
    }


def test_run_starts_at_the_first_top_weekend_and_fills_missing_ones():
    r = mch.run([("2019-04-26", 70), ("2019-05-03", 12), ("2019-05-24", 30)])
    assert r == {"from": "2019-05-03", "to": "2019-05-24", "points": [12, None, None, 30], "weeks": [0, None, None, 3]}
    assert mch.run([("2019-04-26", 80)]) is None


def test_holiday_weekends_snap_to_their_friday():
    days = pd.Series(["2019-11-27", "2019-11-28", "2019-11-29", "2019-12-06"])  # Wed, Thu, Fri, Fri
    assert mch.friday(days).dt.strftime("%Y-%m-%d").tolist() == ["2019-11-29"] * 3 + ["2019-12-06"]


def test_run_ends_before_a_later_re_release():
    # Dazed and Confused: three weekends in 1993, then a 2024 re-release filed under the same Mojo release
    weeks = [("1993-09-24", 14), ("1993-10-01", 12), ("1993-10-08", 17), ("2024-12-27", 42)]
    assert mch.run(weeks) == {"from": "1993-09-24", "to": "1993-10-08", "points": [14, 12, 17], "weeks": [0, 1, 2]}
    # a gap of exactly GAP_WEEKS weekends stays in the run
    r = mch.run([("2000-01-07", 5), ("2000-03-03", 40)])
    assert r["to"] == "2000-03-03" and len(r["points"]) == 9
