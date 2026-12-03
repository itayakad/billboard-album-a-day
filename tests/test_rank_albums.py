import numpy as np
import pandas as pd
import pytest

import rank_albums as ra


def test_normalize_lowercases_and_strips_punctuation():
    s = ra.normalize(pd.Series(["  Sgt. Pepper's   Lonely Hearts! ", None]))
    assert list(s) == ["sgt peppers lonely hearts", ""]


def test_weekly_points_probit_shape():
    pts = ra.weekly_points([1, 10, 100, 101, 200], [200] * 5)
    assert pts[0] == pytest.approx(2.807, abs=0.01)  # #1
    assert pts[1] == pytest.approx(1.670, abs=0.01)  # #10
    assert pts[2] == pytest.approx(0.006, abs=0.01)  # #100 just above zero
    assert pts[3] == 0 and pts[4] == 0  # bottom half scores nothing
    assert np.all(np.diff(pts) <= 0)  # better rank never scores less


def test_weekly_points_censors_ranks_past_listed_positions():
    # A chart that only listed 100 positions: rank 150 is unknown -> 0
    assert ra.weekly_points([50, 150], [100, 100])[1] == 0


@pytest.mark.parametrize(
    "title,base",
    [
        ("Rumours (Deluxe)", "Rumours"),
        ("Nevermind: 20th Anniversary Edition", "Nevermind"),
        ("Abbey Road - Remastered", "Abbey Road"),
        ("21 Deluxe", "21"),
        ("Thriller", "Thriller"),
    ],
)
def test_base_title_strips_rerelease_suffixes(title, base):
    assert ra.base_title(title) == base


def _albums(rows):
    df = pd.DataFrame(rows, columns=["title", "performer", "raw"])
    df["debut_week"] = pd.Timestamp("2000-01-01")
    df["peak"], df["weeks_charted"] = 1, 10
    df.index = ra.normalize(df["title"]) + "\x1f" + ra.normalize(df["performer"])
    return df


def test_rerelease_mask_only_flags_when_original_exists():
    a = _albums(
        [
            ("Rumours", "Fleetwood Mac", 5),
            ("Rumours (Deluxe)", "Fleetwood Mac", 1),  # original present -> re-release
            ("Lonely Album (Deluxe)", "Somebody", 1),  # no original -> kept
            ("Red (Taylor's Version)", "Taylor Swift", 3),  # always a re-release
        ]
    )
    assert list(ra.rerelease_mask(a)) == [False, True, False, True]


def test_filter_compilations_rules_keep_list_and_report(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)  # excluded.csv is written to the cwd
    (tmp_path / "ex.csv").write_text("title,performer\nManual Drop,Band\n")
    (tmp_path / "keep.csv").write_text("title,performer\nThe Collection Of Songs,Real Band\n")
    a = _albums(
        [
            ("Greatest Hits", "Queen", 9),  # title rule
            ("Now That's What I Call Music! 5", "Various Artists", 4),  # various-artists rule
            ("Manual Drop", "Band", 2),  # manual rule
            ("The Collection Of Songs", "Real Band", 2),  # title rule, rescued by keep list
            ("Hamilton Greatest Hits", "Original Broadway Cast", 2),  # cast albums are exempt
            ("Thriller", "Michael Jackson", 10),
        ]
    )
    kept = ra.filter_compilations(a, "ex.csv", "keep.csv")
    assert sorted(kept["title"]) == ["Hamilton Greatest Hits", "The Collection Of Songs", "Thriller"]
    report = pd.read_csv(tmp_path / "excluded.csv")
    assert set(report["rule"]) == {"1:title", "2:various-artists", "3:manual"}


def test_main_end_to_end(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    rows = []
    for w, week in enumerate(pd.date_range("1990-01-06", periods=6, freq="7D")):
        for r, (t, p) in enumerate([("Big Album", "Star"), ("Mid Album", "Band"), ("Greatest Hits", "Star")], 1):
            rows.append((week.date(), r if w < 4 or t != "Mid Album" else 150, t, p))
        rows.append((week.date(), 200, "Filler", "Nobody"))
    pd.DataFrame(rows, columns=["chart_week", "current_week", "title", "performer"]).to_csv("chart.csv", index=False)
    (tmp_path / "ex.csv").write_text("title,performer\n")
    (tmp_path / "keep.csv").write_text("title,performer\n")
    monkeypatch.setattr(
        "sys.argv",
        [
            "rank_albums.py",
            "--csv",
            "chart.csv",
            "--out",
            "out.csv",
            "--exclusions",
            "ex.csv",
            "--keep-list",
            "keep.csv",
            "--top-k",
            "2",
        ],
    )
    ra.main()
    out = pd.read_csv("out.csv")
    assert list(out["title"]) == ["Big Album", "Mid Album"]  # compilation and zero-score albums dropped
    assert list(out["rank"]) == [1, 2]
    assert out.loc[0, "peak"] == 1 and out.loc[0, "weeks_charted"] == 6
