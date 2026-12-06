import json

import top_songs as ts


def fake_deezer(albums_by_query, tracks_by_album):
    def get(url):
        if "/search/album" in url:
            for q, data in albums_by_query.items():
                if q in url:
                    return {"data": data}
            return {"data": []}
        album_id = int(url.split("/album/")[1].split("/")[0])
        return {"data": tracks_by_album.get(album_id, [])}

    return get


def test_find_album_checks_artist_and_title(monkeypatch):
    monkeypatch.setattr(
        ts,
        "get",
        fake_deezer(
            {
                "Rumours": [
                    {"id": 1, "title": "Rumours", "artist": {"name": "Tribute Band"}},
                    {"id": 2, "title": "Rumours (Remastered)", "artist": {"name": "Fleetwood Mac"}},
                ]
            },
            {},
        ),
    )
    assert ts.find_album("Rumours", "Fleetwood Mac")["id"] == 2
    assert ts.find_album("Tusk", "Fleetwood Mac") is None


def test_top_song_picks_highest_rank(monkeypatch):
    monkeypatch.setattr(
        ts,
        "get",
        fake_deezer(
            {"Loose": [{"id": 7, "title": "Loose", "artist": {"name": "Nelly Furtado"}}]},
            {
                7: [
                    {"title": "Maneater", "rank": 600},
                    {"title": "Promiscuous (feat. Timbaland)", "title_short": "Promiscuous", "rank": 900},
                ]
            },
        ),
    )
    assert ts.top_song("Loose", "Nelly Furtado") == {"song": "Promiscuous", "deezerAlbum": 7}


def test_norm_folds_accents_and_keeps_all_bracket_titles():
    assert ts.norm("Björk") == "bjork"
    assert ts.norm("Rumours (Remastered)") == "rumours"
    assert ts.norm("[Hybrid Theory]") == "hybridtheory"


def test_title_match():
    assert ts.title_match("rumours", "rumours") and ts.title_match("rumoursdeluxe", "rumours")
    assert ts.title_match("theblackalbum", "blackalbum")  # long enough to match inside
    assert not ts.title_match("thepost", "post")  # too short to match inside
    assert not ts.title_match("", "x")


def _itunes(artist, tracks):
    return {
        "results": [{"wrapperType": "collection", "artistName": artist}]
        + [{"wrapperType": "track", "trackName": t} for t in tracks]
    }


def test_soundtrack_matched_by_itunes_tracklist_and_artist(monkeypatch):
    monkeypatch.setattr(ts.time, "sleep", lambda s: None)
    deezer = fake_deezer(
        {
            "Graduate": [
                {"id": 1, "title": "The Graduate", "artist": {"name": "Telugu Hits"}},  # wrong artist
                {"id": 2, "title": "The Graduate (Piano)", "artist": {"name": "Piano Covers"}},  # cover album
                {"id": 3, "title": "The Graduate", "artist": {"name": "Simon & Garfunkel"}},
                {"id": 4, "title": "The Graduate", "artist": {"name": "Simon and Garfunkel"}},
            ]
        },
        {
            3: [{"title": "Other"}, {"title": "Another"}, {"title": "More"}, {"title": "Last"}],  # wrong tracks
            4: [{"title": "Mrs. Robinson"}, {"title": "The Sound of Silence"}, {"title": "April Come She Will"}],
        },
    )

    def get(url):
        if "itunes.apple.com" in url:
            assert "id=123" in url
            return _itunes("Simon & Garfunkel", ["Mrs. Robinson", "The Sound of Silence", "April Come She Will"])
        return deezer(url)

    monkeypatch.setattr(ts, "get", get)
    url = "https://music.apple.com/us/album/the-graduate/123?uo=4"
    assert ts.find_album("The Graduate", "Soundtrack", url)["id"] == 4
    assert ts.find_album("The Graduate", "Soundtrack", "https://music.apple.com/us/search?term=x") is None


def test_same_tracks_needs_most_tracks_shared(monkeypatch):
    monkeypatch.setattr(
        ts, "get", fake_deezer({}, {1: [{"title": "A"}, {"title": "B"}, {"title": "C"}, {"title": "D"}]})
    )
    assert ts.same_tracks(1, {"a", "b", "c"})
    assert not ts.same_tracks(1, {"a", "b", "x", "y"})


def test_overrides_win_for_listed_albums(tmp_path, monkeypatch):
    f = tmp_path / "o.json"
    f.write_text(json.dumps({"a": {"album": "A", "song": "Picked"}, "gone": {"album": "G", "song": "X"}}))
    monkeypatch.setattr(ts, "OVERRIDES", f)
    assert ts.apply_overrides({"a": "Deezer", "b": "B"}, {"a", "b"}) == {"a": "Picked", "b": "B"}


def test_real_overrides_name_listed_albums():
    ids = {a["id"] for a in ts.album_data.load()}
    overrides = json.loads(ts.OVERRIDES.read_text())
    assert overrides and all(k in ids and v["song"].strip() for k, v in overrides.items())
