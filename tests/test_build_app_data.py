import json

import pandas as pd

import build_app_data as bad


def test_score_prefers_exact_album_and_artist():
    good = {"collectionName": "Rumours", "artistName": "Fleetwood Mac"}
    deluxe = {"collectionName": "Rumours (Super Deluxe)", "artistName": "Fleetwood Mac"}
    wrong = {"collectionName": "Rumours", "artistName": "Some Cover Band"}

    def s(r):
        return bad.score("Rumours", "Fleetwood Mac", r)

    assert s(good) > s(wrong)
    assert s(deluxe) >= 0.95 * 0.6 + 0.4  # prefix match counts as a near-exact title
    assert s(good) >= 0.99


def test_main_no_itunes_builds_shuffled_list(tmp_path, monkeypatch):
    pd.DataFrame(
        {
            "rank": [1, 2, 3],
            "title": ["A", "B", "C"],
            "performer": ["X", "Y", "Z"],
            "debut_week": ["1999-05-01"] * 3,
            "peak": [1, 2, 3],
            "weeks_charted": [10, 9, 8],
            "weeks_top100": [5, 4, 3],
        }
    ).to_csv(tmp_path / "r.csv", index=False)
    out = tmp_path / "albums.json"
    argv = ["x", "--rankings", str(tmp_path / "r.csv"), "--out", str(out), "--no-itunes", "--seed", "1"]
    monkeypatch.setattr("sys.argv", argv)
    bad.main()
    first = json.loads(out.read_text())
    assert sorted(a["title"] for a in first) == ["A", "B", "C"]
    a = next(x for x in first if x["title"] == "A")
    assert a["id"] == bad.hashlib.sha1(b"a|x").hexdigest()[:10]
    assert a["releaseYear"] == "1999" and a["artwork"] is None
    assert "music.apple.com/us/search" in a["appleUrl"] and "open.spotify.com/search" in a["spotifySearchUrl"]
    bad.main()  # same seed -> same order (the schedule depends on this)
    assert [x["id"] for x in json.loads(out.read_text())] == [x["id"] for x in first]
