import album_data
import previews as pv


def test_apple_id():
    assert pv.apple_id({"appleUrl": "https://music.apple.com/us/album/x/1440812141?uo=4"}) == "1440812141"
    assert pv.apple_id({"appleUrl": "https://music.apple.com/us/album/x/123"}) == "123"
    assert pv.apple_id({}) is None


def test_pick_track_prefers_top_song_else_first():
    tracks = [("Intro", "u1"), ("Start Me Up (Remastered)", "u2")]
    assert pv.pick_track(tracks, "Start Me Up") == ("Start Me Up (Remastered)", "u2")
    assert pv.pick_track(tracks, "Missing") == ("Intro", "u1")
    assert pv.pick_track(tracks, None) == ("Intro", "u1")
    assert pv.pick_track([], "x") is None


def test_same():
    assert pv.same("Liquid Swords (Expanded Edition)", "Liquid Swords")
    assert pv.same("ROSALÍA", "Rosalia")
    assert not pv.same("Legend of the Liquid Sword", "Liquid Swords")


def _fake_get(responses):
    def get(url):
        for key, body in responses.items():
            if key in url:
                return body
        return {}

    return get


def test_find_itunes_by_apple_id(monkeypatch):
    pv._itunes.clear()
    monkeypatch.setattr(pv.time, "sleep", lambda s: None)
    monkeypatch.setattr(
        pv,
        "get",
        _fake_get(
            {
                "lookup": {
                    "results": [
                        {"wrapperType": "collection"},
                        {"wrapperType": "track", "collectionId": 1, "trackName": "A", "previewUrl": "ua"},
                        {"wrapperType": "track", "collectionId": 1, "trackName": "Hit", "previewUrl": "uh"},
                    ]
                }
            }
        ),
    )
    album = {"title": "T", "performer": "P", "appleUrl": "https://m/1?x", "topSong": "Hit"}
    assert pv.find(album) == {"source": "itunes", "url": "uh", "track": "Hit"}


def test_prefetch_batches_and_groups_by_album(monkeypatch):
    pv._itunes.clear()
    urls = []
    monkeypatch.setattr(pv.time, "sleep", lambda s: None)
    monkeypatch.setattr(
        pv,
        "get",
        lambda u: (
            urls.append(u)
            or {"results": [{"wrapperType": "track", "collectionId": 1, "trackName": "A", "previewUrl": "ua"}]}
        ),
    )
    pv.prefetch_itunes(["1", "2", "3"], batch=2)
    assert len(urls) == 2 and "id=1,2" in urls[0]
    assert pv.itunes_tracks("1")[0] == ("A", "ua") and pv.itunes_tracks("2") == []


def test_find_falls_back_to_deezer_track_id(monkeypatch):
    monkeypatch.setattr(
        pv,
        "get",
        _fake_get(
            {
                "itunes.apple.com/search": {"results": []},
                "deezer.com/search/album": {
                    "data": [
                        {"id": 9, "title": "Other", "artist": {"name": "GZA"}},
                        {"id": 7, "title": "Liquid Swords (Expanded)", "artist": {"name": "GZA"}},
                    ]
                },
                "deezer.com/album/7/tracks": {
                    "data": [
                        {"id": 1, "title": "Liquid Swords", "preview": "p"},
                        {"id": 2, "title": "X", "preview": ""},
                    ]
                },
            }
        ),
    )
    album = {"title": "Liquid Swords", "performer": "GZA", "topSong": "Shadowboxin'"}
    assert pv.find(album) == {"source": "deezer", "deezerId": "1", "track": "Liquid Swords"}


def test_main_saves_found_and_skips_done(tmp_path, monkeypatch):
    col = tmp_path / "collection.json"
    album_data.save(
        [{"id": k, "title": k.upper(), "performer": "P"} for k in "ab"]
        + [{"id": "c", "preview": {"source": "itunes"}}],
        col,
    )
    looked = []
    monkeypatch.setattr(pv, "find", lambda a, o=None: looked.append(a["id"]) or ({"x": 1} if a["id"] == "a" else None))
    monkeypatch.setattr(pv, "prefetch_itunes", lambda ids: None)
    missing = pv.main([], col, tmp_path / "none.json")
    assert looked == ["a", "b"]
    assert [x.get("preview") for x in album_data.load(col)] == [{"x": 1}, None, {"source": "itunes"}]
    assert len(missing) == 1 and missing[0].startswith("b ")


def test_find_uses_overrides(monkeypatch):
    pv._itunes.clear()
    pv._itunes["55"] = [("Hit", "uh")]
    monkeypatch.setattr(
        pv, "get", _fake_get({"deezer.com/album/9/tracks": {"data": [{"id": 3, "title": "Song", "preview": "p"}]}})
    )
    album = {"title": "?", "performer": "X", "topSong": "Hit"}
    assert pv.find(album, {"deezerAlbum": "9"}) == {"source": "deezer", "deezerId": "3", "track": "Song"}
    assert pv.find(album, {"itunesAlbum": "55"}) == {"source": "itunes", "url": "uh", "track": "Hit"}
    assert pv.load_overrides(pv.OVERRIDES)  # the real file parses
