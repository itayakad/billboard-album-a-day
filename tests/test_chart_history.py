import album_data
import chart_history as ch
import pandas as pd


def _series(weeks_ranks):
    return pd.Series({pd.Timestamp(w): r for w, r in weeks_ranks}).sort_index()


def test_run_keeps_weekly_points_and_short_gaps():
    s = _series([("2020-01-04", 5), ("2020-01-11", 1), ("2020-01-25", 9)])
    assert ch.run(s) == {"from": "2020-01-04", "to": "2020-01-25", "points": [5, 1, 9], "weeks": [0, 1, 3]}


def test_run_breaks_between_stints_without_plotting_the_gap():
    s = _series([("2000-01-01", 10), ("2000-01-08", 12), ("2010-01-02", 20)])
    r = ch.run(s)
    assert r["points"] == [10, 12, None, 20] and r["weeks"] == [0, 1, None, 522]


def test_run_shrinks_long_runs_to_best_rank_per_slice():
    weeks = pd.date_range("2000-01-01", periods=8, freq="7D")
    s = pd.Series([50, 3, 7, 100, 9, 9, 2, 40], index=weeks)
    r = ch.run(s, points=4)
    assert r["points"] == [3, 7, 9, 2] and r["weeks"] == [1, 2, 4, 6]


def test_shrink_and_stints():
    assert ch.shrink([(0, 5), (1, 4)], 5) == [(0, 5), (1, 4)]
    assert ch.shrink([(0, 5), (1, 4), (2, 3), (3, 2), (4, 1)], 2) == [(1, 4), (4, 1)]
    s = _series([("2000-01-01", 1), ("2000-01-29", 2), ("2000-03-04", 3)])
    assert ch.stints(s) == [[(0, 1), (4, 2)], [(9, 3)]]


def test_main_sets_chart_by_album_id(tmp_path):
    csv = tmp_path / "c.csv"
    pd.DataFrame(
        {
            "chart_week": ["2020-01-04", "2020-01-11"],
            "current_week": [2, 1],
            "title": ["Tattoo You", "Tattoo You"],
            "performer": ["The Rolling Stones", "The Rolling Stones"],
        }
    ).to_csv(csv, index=False)
    import extra_stats

    aid = extra_stats.album_id("Tattoo You", "The Rolling Stones")
    col = tmp_path / "collection.json"
    album_data.save([{"id": aid}, {"id": "other"}], col)
    ch.main(csv, col)
    out = album_data.load(col)
    assert out[0]["chart"] == {"from": "2020-01-04", "to": "2020-01-11", "points": [2, 1], "weeks": [0, 1]}
    assert "chart" not in out[1]
