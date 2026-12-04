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


def test_resolve_writes_only_new_entries(tmp_path, monkeypatch):
    out = tmp_path / "top_songs.json"
    out.write_text(json.dumps({"have": "Old Song"}))
    monkeypatch.setattr(ts, "OUT", out)
    monkeypatch.setattr(ts, "top_song", lambda t, p: {"song": f"{t} hit"} if t != "Nothing" else None)
    albums = [
        {"id": "have", "title": "X", "performer": "Y"},
        {"id": "new", "title": "Fresh", "performer": "Z"},
        {"id": "none", "title": "Nothing", "performer": "Z"},
    ]
    assert ts.resolve(albums, [0, 1, 2]) == 1
    assert json.loads(out.read_text()) == {"have": "Old Song", "new": "Fresh hit"}


def test_prune_drops_albums_no_longer_listed(tmp_path, monkeypatch):
    out = tmp_path / "top_songs.json"
    out.write_text(json.dumps({"keep": "Song A", "gone": "Song B"}))
    monkeypatch.setattr(ts, "OUT", out)
    assert ts.prune([{"id": "keep"}]) == 1
    assert json.loads(out.read_text()) == {"keep": "Song A"}
