import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import movie_blurbs  # noqa: E402


def test_film_context_takes_the_first_page_that_is_a_film(monkeypatch):
    pages = {
        "Heat (1995 film)": ("Heat is a 1995 American crime film directed by Michael Mann.", "Heat (1995 film)"),
        "Heat": ("Heat is energy transferred between systems.", "Heat"),
    }

    def fake_extract(page):
        if page not in pages:
            raise KeyError(page)
        return pages[page]

    monkeypatch.setattr(movie_blurbs, "_extract", fake_extract)
    text, url = movie_blurbs.film_context("Heat", 1995)
    assert text.startswith("Heat is a 1995") and url == "https://en.wikipedia.org/wiki/Heat_(1995_film)"
    pages.pop("Heat (1995 film)")
    assert movie_blurbs.film_context("Heat", 1995) == ("", None)  # the physics page isn't a film


def test_write_blurb_uses_director_and_overview(monkeypatch):
    seen = {}
    monkeypatch.setattr(movie_blurbs, "film_context", lambda t, y: ("Context.", "https://w/X"))

    def fake_gemini(prompt, key):
        seen["prompt"] = prompt
        return "First sentence here. Second one here. Watch for the opening.", "model-x"

    monkeypatch.setattr(movie_blurbs, "gemini", fake_gemini)
    out = movie_blurbs.write_blurb("f1", "X", 2000, {"director": "Jane Doe", "overview": "A plot."}, "key")
    assert "directed by Jane Doe" in seen["prompt"] and "A plot." in seen["prompt"]
    assert out == {"blurb": "First sentence here. Second one here. Watch for the opening.", "source": "https://w/X",
                   "model": "model-x"}  # fmt: skip


def test_wiki_candidates_use_known_pages_and_skip_disambiguation(monkeypatch):
    assert movie_blurbs.wiki_candidates("Aladdin", 1992) == ["Aladdin (1992 Disney film)"]
    assert movie_blurbs.wiki_candidates("Heat", 1995)[0] == "Heat (1995 film)"
    monkeypatch.setattr(movie_blurbs, "_extract", lambda p: ("Fighter may refer to: a 2007 film, a 2009 film", p))
    assert movie_blurbs.film_context("Fighter", 2009) == ("", None)
