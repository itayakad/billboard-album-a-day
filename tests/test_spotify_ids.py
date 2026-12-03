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
