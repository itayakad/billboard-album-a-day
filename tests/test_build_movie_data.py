import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_movie_data  # noqa: E402


def test_build_joins_catalogue_scores_and_media():
    cat = pd.DataFrame({"film_id": ["a", "b", "c"], "title": ["A", "B", "C"], "year": [2008, 1994, 2001]})
    ranks = pd.DataFrame({"film_id": ["a", "b"], "boxoffice_adj": [1.3e9, 5e7], "critic": [94.0, np.nan],
                          "audience": [94.0, 98.0]})  # fmt: skip
    media = {
        "a": {"poster": "/p.jpg", "stills": ["/1.jpg", "/2.jpg"], "runtime": 152, "director": "N",
              "genres": ["Action", "Crime"]},
        "c": {"poster": None, "stills": ["/x.jpg"]},
        "b": {"poster": "/q.jpg", "stills": []},  # no stills yet: left out
    }  # fmt: skip
    media["a"]["trailer"] = "yt1"
    out = build_movie_data.build(
        cat, ranks, media, {"a": {"blurb": "A note.", "source": "https://w/A"}}, {"a": {"wins": 4, "oscars": 2}}
    )
    assert [m["id"] for m in out] == ["a", "c"]
    a, c = out
    assert a["rank"] == 1 and c["rank"] == 3  # place in the catalogue, not in the output
    assert a["poster"] == "https://image.tmdb.org/t/p/w500/p.jpg"
    assert a["stills"] == ["https://image.tmdb.org/t/p/w780/1.jpg", "https://image.tmdb.org/t/p/w780/2.jpg"]
    assert a["genre"] == "Action" and a["boxOffice"] == 1_300_000_000 and a["critic"] == 94
    assert a["trailer"] == "https://www.youtube.com/watch?v=yt1" and a["blurb"] == "A note."
    assert a["blurbSource"] == "https://w/A" and "blurb" not in c and c["trailer"] is None
    assert (a["awards"], a["oscars"], c["awards"]) == (4, 2, None)
    assert c["poster"] is None and c["critic"] is None and c["genre"] is None and c["runtime"] is None


def test_titles_lists_every_catalogue_movie():
    cat = pd.DataFrame({"film_id": ["a", "b"], "title": ["A", "B"], "year": [2008, 1994]})
    assert build_movie_data.titles(cat) == [
        {"id": "a", "title": "A", "year": 2008},
        {"id": "b", "title": "B", "year": 1994},
    ]


def test_movies_with_too_few_stills_are_excluded_from_the_schedule():
    cat = pd.DataFrame({"rank": [1, 2], "film_id": ["a", "b"], "title": ["A", "B"], "year": [2000, 2001]})
    ranks = pd.DataFrame({"film_id": ["a", "b"], "boxoffice_adj": [1e8, 1e8], "critic": [90, 90], "audience": [90, 90]})
    media = {f: {"tmdb_id": 1, "poster": "/p.jpg", "stills": ["/s.jpg"] * n} for f, n in (("a", 5), ("b", 3))}
    a, b = build_movie_data.build(cat, ranks, media)
    assert "excluded" not in a and b["excluded"] is True and len(b["stills"]) == 3


def test_load_awards_applies_hand_corrections(tmp_path):
    (tmp_path / "awards.json").write_text('{"a": {"wins": 16, "oscars": 12}, "b": {"wins": 1, "oscars": 0}}')
    (tmp_path / "awards_overrides.json").write_text('{"a": {"wins": 15, "oscars": 11, "note": "x"}}')
    aw = build_movie_data.load_awards(tmp_path)
    assert aw["a"]["oscars"] == 11 and aw["b"] == {"wins": 1, "oscars": 0}
    assert build_movie_data.load_awards(tmp_path / "missing") == {}


def test_build_adds_poster_colors():
    cat = pd.DataFrame({"film_id": ["a", "b"], "title": ["A", "B"], "year": [2000, 2001]})
    ranks = pd.DataFrame({"film_id": ["a", "b"], "boxoffice_adj": [1e8, 1e8], "critic": [90, 90], "audience": [90, 90]})
    media = {f: {"poster": "/p.jpg", "stills": ["/s.jpg"] * 5} for f in ("a", "b")}
    a, b = build_movie_data.build(cat, ranks, media, colors={"a": ["#112233", "#445566"]})
    assert a["colors"] == ["#112233", "#445566"] and "colors" not in b


def test_load_media_applies_hand_corrections(tmp_path):
    import json

    from build_movie_data import load_media

    (tmp_path / "media.json").write_text(json.dumps({"a": {"runtime": 139, "trailer": "old", "poster": "/p.jpg"}}))
    (tmp_path / "media_overrides.json").write_text(
        json.dumps({"a": {"runtime": 229, "note": "full cut"}, "missing": {"runtime": 1}})
    )
    assert load_media(tmp_path) == {"a": {"runtime": 229, "trailer": "old", "poster": "/p.jpg"}}


def test_build_adds_the_weekly_chart_run():
    cat = pd.DataFrame({"film_id": ["a", "b"], "title": ["A", "B"], "year": [2019, 2019]})
    media = {f: {"poster": None, "stills": ["/1.jpg"]} for f in "ab"}
    run = {"from": "2019-04-26", "to": "2019-05-03", "points": [1, 2], "weeks": [0, 1]}
    a, b = build_movie_data.build(cat, pd.DataFrame({"film_id": []}), media, charts={"a": run})
    assert a["chart"] == run and "chart" not in b
