import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import fill_movie_media as fm  # noqa: E402


def test_find_tmdb_id_prefers_same_title_and_year():
    hits = {"results": [{"id": 1, "title": "12 Angry Men", "year": 1997}, {"id": 2, "title": "12 Angry Men",
            "year": 1957}, {"id": 3, "title": "Twelve", "year": 1957}]}  # fmt: skip
    assert fm.find_tmdb_id("12 Angry Men", 1957, search=lambda q: hits) == 2
    assert fm.find_tmdb_id("Nothing", 1900, search=lambda q: hits) is None


def test_split_turns_a_built_movie_into_the_script_files():
    item = {
        "tmdbId": 389,
        "poster": "https://image.tmdb.org/t/p/w500/p.jpg",
        "stills": ["https://image.tmdb.org/t/p/w780/1.jpg", "https://image.tmdb.org/t/p/w780/2.jpg"],
        "runtime": 97,
        "director": "Sidney Lumet",
        "genres": ["Drama"],
        "overview": "Jurors.",
        "trailer": "https://www.youtube.com/watch?v=abc",
        "blurb": "A note.",
        "blurbSource": "https://w/12",
        "awards": 2,
        "oscars": 0,
        "colors": ["#111111", "#222222"],
    }
    media, blurb, awards, colors = fm.split(item)
    assert media["tmdb_id"] == 389 and media["poster"] == "/p.jpg" and media["stills"] == ["/1.jpg", "/2.jpg"]
    assert media["trailer"] == "abc" and media["genres"] == ["Drama"] and media["director"] == "Sidney Lumet"
    assert blurb == {"blurb": "A note.", "source": "https://w/12", "model": "build-item"}
    assert awards == {"wins": 2, "oscars": 0} and colors == ["#111111", "#222222"]
    assert fm.split({"stills": [], "awards": None})[1:3] == (None, None)  # no blurb or awards: nothing to save
