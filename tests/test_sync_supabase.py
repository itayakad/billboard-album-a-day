import hashlib
import json

import pandas as pd
import pytest
import sync_supabase as ss


def test_album_ids_match_the_app():
    ids = ss.album_ids(pd.Series(["Rumours!"]), pd.Series(["Fleetwood  Mac"]))
    assert ids[0] == hashlib.sha1(b"rumours|fleetwood mac").hexdigest()[:10]


def test_chart_weeks_keeps_best_rank_per_album_week(tmp_path):
    p = tmp_path / "chart.csv"
    pd.DataFrame(
        {
            "chart_week": ["2020-01-04", "2020-01-04", "2020-01-11"],
            "current_week": [9, 3, 5],
            "title": ["Abbey Road", "Abbey Road!", "Abbey Road"],
            "performer": ["The Beatles"] * 3,
            "last_week": [0, 0, 0],
        }
    ).to_csv(p, index=False)
    rows = ss.chart_weeks(p)
    assert [(r["week"], r["rank"]) for r in rows] == [("2020-01-04", 3), ("2020-01-11", 5)]
    assert len({r["album_id"] for r in rows}) == 1


def test_rankings_rows_are_json_safe(tmp_path):
    a = tmp_path / "albums.csv"
    pd.DataFrame(
        {
            "rank": [2, 1],
            "title": ["B", "A"],
            "performer": ["X", "Y"],
            "debut_week": ["2001-01-01", "2002-01-01"],
            "peak": [3, 1],
            "weeks_charted": [10, 20],
            "score": [1.23456, 2.0],
            "critic_score": [float("nan"), 0.5],
        }
    ).to_csv(a, index=False)
    rows = ss.album_rankings(a)
    assert [r["rank"] for r in rows] == [1, 2] and rows[1]["critic_score"] is None and rows[1]["score"] == 1.2346
    m = tmp_path / "movies.csv"
    pd.DataFrame(
        {
            "rank": [1],
            "film_id": ["f1"],
            "rt_id": [None],
            "imdb_id": ["tt1"],
            "title": ["Heat"],
            "year": [1995],
            "gross": [float("nan")],
            "boxoffice_adj": [1.5e8],
            "critic": [88.0],
            "audience": [94.0],
            "imdb_rating": [8.3],
            "score": [1.0],
        }
    ).to_csv(m, index=False)
    (row,) = ss.movie_rankings(m)
    assert row["gross"] is None and row["boxoffice_adj"] == 150000000 and row["rt_id"] is None
    json.dumps(rows + [row])  # sendable


def test_main_sends_chunks_replacing_on_the_first(monkeypatch):
    sent = []
    monkeypatch.setattr(ss, "SOURCES", {"album_rankings": lambda: [{"album_id": str(i)} for i in range(5)]})
    monkeypatch.setattr(ss, "CHUNK", 2)
    monkeypatch.setattr(ss, "load_env", lambda: None)
    monkeypatch.setattr(ss, "post", lambda t, rows, replace, token: sent.append((t, len(rows), replace)))
    monkeypatch.setenv("LOAD_TOKEN", "x")
    monkeypatch.setattr("sys.argv", ["sync_supabase.py"])
    ss.main()
    assert sent == [("album_rankings", 2, True), ("album_rankings", 2, False), ("album_rankings", 1, False)]


def test_main_needs_a_token(monkeypatch):
    monkeypatch.setattr(ss, "load_env", lambda: None)
    monkeypatch.delenv("LOAD_TOKEN", raising=False)
    monkeypatch.setattr("sys.argv", ["sync_supabase.py"])
    with pytest.raises(SystemExit):
        ss.main()
