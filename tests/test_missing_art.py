import album_data
import missing_art as ma


def _fake_get(url):
    if "search/album" in url:
        if "Lost" in url or "Fences" in url:
            return {"data": []}
        return {
            "data": [
                {"id": 7, "title": "Thriller", "artist": {"name": "Michael Jackson"}, "cover_xl": "https://c/x.jpg"}
            ]
        }
    if url.endswith("/album/7"):
        return {"genres": {"data": [{"name": "Pop"}]}, "nb_tracks": 9}
    raise AssertionError(url)


WIKITEXT = """{{Infobox album
| name = No Fences
| cover = No Fences.jpg
| genre = {{hlist|[[Country music|country]]|[[Honky-tonk]]}}
}}
==Track listing==
{{Track listing
| title1 = The Thunder Rolls
| title2 = New Way to Fly
| title3 = Friends in Low Places
}}"""


def _fake_wiki(url):
    if "action=parse" in url:
        return {"parse": {"wikitext": {"*": WIKITEXT}}}
    return {"query": {"pages": {"-1": {"imageinfo": [{"url": "https://upload.wikimedia.org/en/nf.jpg?utm=x"}]}}}}


def test_fill_from_deezer_only_what_is_missing(tmp_path, monkeypatch):
    monkeypatch.setattr(ma.top_songs, "get", _fake_get)
    monkeypatch.setattr(ma, "wikipedia_info", lambda t, p, y=None, i=None: {})
    path = tmp_path / "collection.json"
    albums = [
        {"id": "t1", "title": "Thriller", "performer": "Michael Jackson", "artwork": None, "genre": None},
        {"id": "t2", "title": "Thriller", "performer": "Michael Jackson", "artwork": None, "genre": "R&B"},
        {"id": "l", "title": "Lost", "performer": "Nobody", "artwork": None},
        {"id": "h", "title": "Has All", "performer": "X", "artwork": "https://keep", "genre": "Rock"},
    ]
    albums[1]["stats"] = {"first": "1982-12-25", "last": "1990-01-01", "tracks": 7}
    albums[3]["stats"] = {"tracks": 5}
    album_data.save(albums, path)
    assert ma.fill(albums, path) == 2
    t1, t2, lost, has = album_data.load(path)
    assert (t1["artwork"], t1["genre"], t1["stats"]) == ("https://c/x.jpg", "Pop", {"tracks": 9})
    # existing genre and stats kept; only the cover was missing
    assert (t2["artwork"], t2["genre"], t2["stats"]["tracks"], t2["stats"]["first"]) == (
        "https://c/x.jpg",
        "R&B",
        7,
        "1982-12-25",
    )
    assert lost["artwork"] is None and has["artwork"] == "https://keep"


def test_falls_back_to_wikipedia_for_cover_genre_and_tracks(tmp_path, monkeypatch):
    monkeypatch.setattr(ma.top_songs, "get", _fake_get)
    monkeypatch.setattr(
        ma.blurbs, "wikipedia_context", lambda t, p, y=None: ("text", "https://en.wikipedia.org/wiki/No_Fences")
    )
    monkeypatch.setattr(ma.blurbs, "http_json", _fake_wiki)
    path = tmp_path / "collection.json"
    albums = [{"id": "nf", "title": "No Fences", "performer": "Garth Brooks", "artwork": None, "releaseYear": "1990"}]
    album_data.save(albums, path)
    assert ma.fill(albums, path) == 1
    (nf,) = album_data.load(path)
    assert (nf["artwork"], nf["genre"], nf["stats"]) == (
        "https://upload.wikimedia.org/en/nf.jpg",
        "Country",
        {"tracks": 3},
    )


def test_infobox_genre_and_track_count():
    assert ma.infobox_genre(WIKITEXT) == "Country"
    assert ma.infobox_genre("| genre = [[Hip hop music|Hip hop]]") == "Hip hop"
    assert ma.infobox_genre("| genre = Pop") == "Pop"
    listed = "| genre      = \n* [[Country pop]]\n* [[neotraditional country]]\n| length = 34:32"
    assert ma.infobox_genre(listed) == "Country pop"
    assert ma.infobox_genre("no infobox") is None
    assert ma.track_count(WIKITEXT) == 3 and ma.track_count("nothing") is None


def test_wikipedia_info_empty_without_article(monkeypatch):
    monkeypatch.setattr(ma.blurbs, "wikipedia_context", lambda t, p, y=None: ("", None))
    assert ma.wikipedia_info("X", "Y") == {}


def test_wikipedia_info_uses_a_pinned_page(monkeypatch):
    monkeypatch.setattr(ma.blurbs, "wiki_overrides", lambda: {"tcb": "TCB (TV program)"})
    monkeypatch.setattr(ma.blurbs, "wikipedia_context", lambda *a: (_ for _ in ()).throw(AssertionError("searched")))
    pages = []
    monkeypatch.setattr(ma.blurbs, "http_json", lambda url: pages.append(url) or _fake_wiki(url))
    assert ma.wikipedia_info("TCB", "Diana Ross", "1968", "tcb")["genre"] == "Country"
    assert "TCB+%28TV+program%29" in pages[0]
