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


def test_main_previous_and_pin_days_keep_served_days_and_reuse_links(tmp_path, monkeypatch):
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
    aid = lambda t, p: bad.hashlib.sha1(f"{t}|{p}".encode()).hexdigest()[:10]  # noqa: E731
    old = [  # day 0 = "Gone" (no longer ranked), day 1 = "B"; "C" already has art + a Spotify link
        {"id": aid("gone", "w"), "rank": 9, "title": "Gone", "performer": "W", "artwork": "g.jpg"},
        {"id": aid("b", "y"), "rank": 5, "title": "B", "performer": "Y", "artwork": "b.jpg"},
        {"id": aid("c", "z"), "rank": 6, "title": "C", "performer": "Z", "artwork": "c.jpg", "spotifyUrl": "s"},
    ]
    (tmp_path / "prev.json").write_text(json.dumps(old))
    out = tmp_path / "albums.json"
    argv = ["x", "--rankings", str(tmp_path / "r.csv"), "--out", str(out), "--no-itunes", "--top", "4"]
    argv += ["--previous", str(tmp_path / "prev.json"), "--pin-days", "2"]
    monkeypatch.setattr("sys.argv", argv)
    bad.main()
    new = json.loads(out.read_text())
    assert [a["title"] for a in new[:2]] == ["Gone", "B"]  # served days unchanged
    assert sorted(a["title"] for a in new[2:]) == ["A", "C"]  # rest of the top 4; B isn't repeated
    assert new[1]["rank"] == 2  # pinned album still gets its new rank
    c = next(a for a in new if a["title"] == "C")
    assert c["artwork"] == "c.jpg" and c["spotifyUrl"] == "s" and c["rank"] == 3  # reused, no lookup


def test_keep_order_keeps_every_remaining_album_on_its_day():
    prev = [{"id": i} for i in ["a", "b", "c", "d", "e"]]
    new = [{"id": i, "new": True} for i in ["a", "c", "e", "x", "y"]]  # b and d dropped out
    out = bad.keep_order(prev, new)
    assert [a["id"] for a in out] == ["a", "x", "c", "y", "e"]
    assert out[0]["new"]  # refreshed fields come from the new list
    assert [a["id"] for a in bad.keep_order(prev, new[:3])] == ["a", "c", "e"]  # shrank: gaps close
    assert [a["id"] for a in bad.keep_order(prev[:2], [{"id": "a"}, {"id": "b"}, {"id": "z"}])] == ["a", "b", "z"]


def test_main_keep_order_only_replaces_albums_that_left(tmp_path, monkeypatch):
    aid = lambda t, p: bad.hashlib.sha1(f"{t}|{p}".encode()).hexdigest()[:10]  # noqa: E731
    pd.DataFrame(
        {
            "rank": [1, 2, 3],
            "title": ["A", "C", "N"],
            "performer": ["X", "Z", "Q"],
            "debut_week": ["1999-05-01"] * 3,
            "peak": [1, 2, 3],
            "weeks_charted": [10, 9, 8],
            "weeks_top100": [5, 4, 3],
        }
    ).to_csv(tmp_path / "r.csv", index=False)
    old = [
        {"id": aid("c", "z"), "rank": 6, "title": "C", "performer": "Z", "artwork": "c.jpg"},
        {"id": aid("gone", "w"), "rank": 9, "title": "Gone", "performer": "W"},  # e.g. a compilation removed
        {"id": aid("a", "x"), "rank": 4, "title": "A", "performer": "X", "artwork": "a.jpg"},
    ]
    (tmp_path / "prev.json").write_text(json.dumps(old))
    out = tmp_path / "albums.json"
    argv = ["x", "--rankings", str(tmp_path / "r.csv"), "--out", str(out), "--no-itunes", "--top", "3"]
    monkeypatch.setattr("sys.argv", [*argv, "--previous", str(tmp_path / "prev.json"), "--keep-order"])
    bad.main()
    assert [a["title"] for a in json.loads(out.read_text())] == ["C", "N", "A"]
