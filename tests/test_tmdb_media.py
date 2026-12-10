import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import tmdb_media  # noqa: E402


def img(path, lang=None, avg=5.0, count=1):
    return {"file_path": path, "iso_639_1": lang, "vote_average": avg, "vote_count": count}


def test_pick_stills_orders_least_to_most_popular_iconic_last():
    backdrops = [img(f"/{i}", avg=5 + i * 0.1, count=i + 1) for i in range(30)]
    stills = tmdb_media.pick_stills(backdrops)
    assert len(stills) == 5 and stills[-1] == "/29"  # the most popular is the last still
    pops = [tmdb_media.popularity(next(b for b in backdrops if b["file_path"] == s)) for s in stills]
    assert pops == sorted(pops)


def test_pick_stills_prefers_textless_and_handles_few():
    backdrops = [img("/text", lang="en", avg=10, count=100)] + [img(f"/{i}", count=i + 1) for i in range(6)]
    assert "/text" not in tmdb_media.pick_stills(backdrops)
    few = [img("/a", lang="en"), img("/b", count=5)]
    assert sorted(tmdb_media.pick_stills(few)) == ["/a", "/b"]  # too few textless: take what there is
    assert tmdb_media.pick_stills([]) == []


def test_pick_poster_prefers_english():
    posters = [img("/fr", lang="fr", avg=9, count=50), img("/en1", lang="en", avg=6, count=5),
               img("/en2", lang="en", avg=7, count=9)]  # fmt: skip
    assert tmdb_media.pick_poster(posters) == "/en2"
    assert tmdb_media.pick_poster([img("/fr", lang="fr")]) == "/fr"
    assert tmdb_media.pick_poster([]) is None


def test_tmdb_id_uses_imdb_then_search(monkeypatch):
    calls = []

    def fake_get(path, **params):
        calls.append(path)
        if path.startswith("/find/"):
            return {"movie_results": []}
        return {"results": [{"id": 7}]} if params.get("year") == 1999 else {"results": []}

    monkeypatch.setattr(tmdb_media, "get", fake_get)
    assert tmdb_media.tmdb_id("tt1", "X", 2000) == 7  # not found by IMDb id; search finds it a year off
    assert calls[0] == "/find/tt1"
    monkeypatch.setattr(tmdb_media, "get", lambda path, **p: {"movie_results": [{"id": 3}]})
    assert tmdb_media.tmdb_id("tt2", "Y", 2000) == 3


def test_parse_pick_keeps_valid_unique_numbers_in_order():
    assert tmdb_media.parse_pick("Here you go: [7, 2, 7, 30, 1, 4, 5, 9]", 20) == [7, 2, 1, 4, 5]
    assert tmdb_media.parse_pick("```json\n[3, 0]\n```", 5) == [3, 0]
    assert tmdb_media.parse_pick("no idea", 5) == []


def test_candidates_put_textless_first():
    backdrops = [img("/en", lang="en", avg=10, count=50)] + [img(f"/{i}", count=i + 1) for i in range(3)]
    assert [b["file_path"] for b in tmdb_media.candidates(backdrops)] == ["/2", "/1", "/0", "/en"]
    assert len(tmdb_media.candidates(backdrops, n=2)) == 2


def test_media_uses_the_vision_pick_and_details(monkeypatch):
    info = {
        "runtime": 152,
        "genres": [{"name": "Action"}],
        "credits": {"crew": [{"job": "Director", "name": "Christopher Nolan"}, {"job": "Writer", "name": "X"}]},
        "images": {"backdrops": [img(f"/{i}", count=10 - i) for i in range(8)], "posters": [img("/p", lang="en")]},
    }
    monkeypatch.setattr(tmdb_media, "get", lambda path, **p: info)
    monkeypatch.setattr(tmdb_media, "thumb", lambda path: b"jpg")
    monkeypatch.setattr(tmdb_media, "gemini_pick", lambda images, title, year: [3, 1, 0])
    m = tmdb_media.media(155, "The Dark Knight", 2008)
    assert m["stills"] == ["/3", "/1", "/0"] and m["poster"] == "/p"
    assert m["runtime"] == 152 and m["director"] == "Christopher Nolan" and m["genres"] == ["Action"]


def test_pick_trailer_prefers_official_english_trailers():
    videos = [
        {"site": "YouTube", "key": "teaser", "type": "Teaser", "official": True, "iso_639_1": "en"},
        {"site": "YouTube", "key": "fan", "type": "Trailer", "official": False, "iso_639_1": "en"},
        {"site": "Vimeo", "key": "vimeo", "type": "Trailer", "official": True, "iso_639_1": "en"},
        {"site": "YouTube", "key": "main", "type": "Trailer", "official": True, "iso_639_1": "en"},
        {"site": "YouTube", "key": "bts", "type": "Featurette", "official": True, "iso_639_1": "en"},
    ]
    assert tmdb_media.pick_trailer(videos) == "main"
    assert tmdb_media.pick_trailer(videos[:1]) == "teaser"
    assert tmdb_media.pick_trailer([videos[4]]) is None
