import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import movie_colors  # noqa: E402


def test_resolve_adds_missing_colors_only(monkeypatch):
    asked = []

    def fake(poster):
        asked.append(poster)
        return None if poster == "/bad.jpg" else ["#aa0000", "#0000aa"]

    monkeypatch.setattr(movie_colors, "colors_for", fake)
    media = {"a": {"poster": "/a.jpg"}, "b": {"poster": "/b.jpg"}, "c": {"poster": None}, "d": {"poster": "/bad.jpg"}}
    out = {"b": ["#111111", "#222222"]}
    assert movie_colors.resolve(media, out, workers=1) == 1
    assert out == {"a": ["#aa0000", "#0000aa"], "b": ["#111111", "#222222"]}
    assert sorted(asked) == ["/a.jpg", "/bad.jpg"]  # b already had colors, c has no poster
    assert movie_colors.resolve(media, out, force=True, workers=1) == 2


def test_colors_for_uses_the_album_picker(monkeypatch):
    monkeypatch.setattr(movie_colors.album_colors, "fetch_image", lambda url: url)
    monkeypatch.setattr(movie_colors.album_colors, "palette", lambda img: [((200, 30, 40), 10)])
    monkeypatch.setattr(movie_colors.album_colors, "pick_colors", lambda sw: ["#c81e28", "#c81e28"])
    assert movie_colors.colors_for("/p.jpg") == ["#c81e28", "#c81e28"]
    monkeypatch.setattr(movie_colors.album_colors, "fetch_image", lambda url: (_ for _ in ()).throw(OSError("x")))
    assert movie_colors.colors_for("/p.jpg") is None
