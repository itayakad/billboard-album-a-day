import json

import spotify_ids as sp


def _item(name, artist, kind="album", url="u"):
    return {"name": name, "artists": [{"name": artist}], "album_type": kind, "external_urls": {"spotify": url}}


def test_norm():
    assert sp.norm("Sgt. Pepper's (Remastered) & Friends") == "sgtpeppersandfriends"


def test_pick_requires_artist_and_prefers_exact_album():
    items = [
        _item("Rumours", "Cover Band", url="wrong-artist"),
        _item("Rumours Super Deluxe", "Fleetwood Mac", url="deluxe"),  # prefix match only
        _item("Rumours", "Fleetwood Mac", kind="compilation", url="compilation"),
        _item("Rumours", "Fleetwood Mac", url="exact"),
    ]
    assert sp.pick(items, "Rumours", "Fleetwood Mac")["external_urls"]["spotify"] == "exact"
    assert sp.pick([_item("Other", "Fleetwood Mac")], "Rumours", "Fleetwood Mac") is None


def test_pick_ignores_bracketed_suffixes_and_keeps_first_on_tie():
    # "(Remastered)" etc. normalize away, so ties go to Spotify's own top result
    items = [
        _item("Rumours (2004 Remaster)", "Fleetwood Mac", url="first"),
        _item("Rumours", "Fleetwood Mac", url="second"),
    ]
    assert sp.pick(items, "Rumours", "Fleetwood Mac")["external_urls"]["spotify"] == "first"


def test_resolve_only_fills_missing(monkeypatch):
    monkeypatch.setattr(sp, "token", lambda: "t")
    searched = []
    monkeypatch.setattr(sp, "search", lambda tok, q: searched.append(q) or [_item("Loose", "Nelly Furtado", url="L")])
    albums = [
        {"title": "Loose", "performer": "Nelly Furtado"},
        {"title": "Done", "performer": "X", "spotifyUrl": "already"},
    ]
    assert sp.resolve(albums, [0, 1]) == 1
    assert albums[0]["spotifyUrl"] == "L" and albums[1]["spotifyUrl"] == "already"
    assert len(searched) == 1


def test_backfill_saves_each_chunk_and_what_it_found_before_a_long_ban(monkeypatch):
    monkeypatch.setattr(sp, "token", lambda: "t")
    calls = []

    def fake_search(tok, q):
        calls.append(q)
        if len(calls) > 2:
            raise sp.RateLimited("Spotify asks to wait 9999s")
        return [_item("A", "B", url=f"U{len(calls)}")]

    monkeypatch.setattr(sp, "search", fake_search)
    saves = []
    monkeypatch.setattr(sp, "save", lambda albums, path=None: saves.append([a.get("spotifyUrl") for a in albums]))
    albums = [{"id": f"i{n}", "title": "A", "performer": "B"} for n in range(3)]
    assert sp.backfill(albums, chunk=1) == 2
    assert saves == [["U1", None, None], ["U1", "U2", None], ["U1", "U2", None]]  # last: saved on the ban


def test_search_raises_on_long_retry_after(monkeypatch):
    import urllib.error

    def boom(req):
        raise urllib.error.HTTPError("u", 429, "slow down", {"Retry-After": "86400"}, None)

    monkeypatch.setattr(sp.urllib.request, "urlopen", boom)
    try:
        sp.search("t", "q")
    except sp.RateLimited as e:
        assert "86400" in str(e)
    else:
        raise AssertionError("expected RateLimited")


def test_save_sets_spotify_urls_and_keeps_other_fields(tmp_path):
    path = tmp_path / "collection.json"
    sp.album_data.save([{"id": "a", "artwork": "https://art"}, {"id": "b"}], path)
    sp.save([{"id": "a", "spotifyUrl": "https://open.spotify.com/album/1"}, {"id": "b"}], path)
    assert sp.album_data.load(path) == [
        {"id": "a", "artwork": "https://art", "spotifyUrl": "https://open.spotify.com/album/1"},
        {"id": "b"},
    ]


def test_backfill_skips_albums_not_on_spotify(tmp_path, monkeypatch):
    listed = tmp_path / "nos.json"
    listed.write_text(json.dumps({"skip": "Garth"}))
    monkeypatch.setattr(sp.album_data, "NOT_ON_SPOTIFY", listed)
    monkeypatch.setattr(sp, "token", lambda: "t")
    searched = []
    monkeypatch.setattr(sp, "search", lambda tok, q: searched.append(q) or [])
    monkeypatch.setattr(sp, "save", lambda albums: None)
    sp.backfill(
        [{"id": "skip", "title": "No Fences", "performer": "Garth Brooks"}, {"id": "x", "title": "A", "performer": "B"}]
    )
    assert searched and all("No Fences" not in q for q in searched)
