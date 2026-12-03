import datetime as dt
import json

import daily_blurb as db
import pytest


def test_album_for_cycles_from_epoch():
    albums = [{"id": str(i)} for i in range(3)]
    assert db.album_for(db.EPOCH, albums)["id"] == "0"
    assert db.album_for(db.EPOCH + dt.timedelta(days=4), albums)["id"] == "1"
    assert db.album_for(db.EPOCH - dt.timedelta(days=1), albums)["id"] == "2"


def test_epoch_matches_web_schedule():
    ts = (db.ROOT / "web/src/lib/schedule.ts").read_text()
    assert f'EPOCH = "{db.EPOCH.isoformat()}"' in ts


def test_clean_strips_markdown_and_keeps_listen_for():
    filler = " ".join(["word"] * 30) + "."
    text = f'"**Intro** sentence here. {filler} {filler} Listen for the riff on Start Me Up."'
    out = db.clean(text)
    assert "*" not in out and not out.startswith('"')
    assert out.endswith("Listen for the riff on Start Me Up.")
    assert len(out.split()) <= db.MAX_WORDS


def test_clean_leaves_short_text_alone():
    assert db.clean("One.\n\nTwo. Listen for it.") == "One. Two. Listen for it."


def test_is_album_article():
    lead = "Tattoo You is the sixteenth studio album by the English rock band the Rolling Stones."
    assert db._is_album_article(lead, "Tattoo You", "The Rolling Stones")
    assert not db._is_album_article("Nelly Furtado is a Canadian singer.", "Loose", "Nelly Furtado")


def test_wikipedia_context_skips_artist_page(monkeypatch):
    pages = {
        "Loose (Nelly Furtado album)": (
            "Loose is the third studio album by Nelly Furtado.",
            "Loose (Nelly Furtado album)",
        ),
    }
    monkeypatch.setattr(db, "http_json", lambda url, *a, **k: {"query": {"search": [{"title": "Nelly Furtado"}]}})
    monkeypatch.setattr(db, "_extract", lambda page: pages.get(page, ("", page)))
    text, url = db.wikipedia_context("Loose", "Nelly Furtado")
    assert text.startswith("Loose is") and url.endswith("Loose_%28Nelly_Furtado_album%29")


def test_gemini_falls_back_to_next_model(monkeypatch):
    calls = []

    def fake(url, data=None, headers=None):
        calls.append(url)
        if len(calls) == 1:
            raise RuntimeError("503 high demand")
        return {"candidates": [{"content": {"parts": [{"text": "Hello."}]}}]}

    monkeypatch.setattr(db, "http_json", fake)
    monkeypatch.setattr(db, "MODELS", ["m1", "m2"])
    assert db.gemini("p", "key") == ("Hello.", "m2")


def test_gemini_raises_when_all_fail(monkeypatch):
    monkeypatch.setattr(db, "http_json", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    monkeypatch.setattr(db, "MODELS", ["m1"])
    with pytest.raises(RuntimeError):
        db.gemini("p", "key")


def test_main_writes_blurb_and_skips_existing(tmp_path, monkeypatch):
    albums = [{"id": "abc", "title": "Tattoo You", "performer": "The Rolling Stones", "releaseYear": "1981"}]
    monkeypatch.setattr(db.json, "loads", lambda s, _l=json.loads: albums if s == "ALBUMS" else _l(s))
    monkeypatch.setattr(db, "ALBUMS", type("P", (), {"read_text": lambda self: "ALBUMS"})())
    monkeypatch.setattr(db, "wikipedia_context", lambda t, p: ("ctx", "https://en.wikipedia.org/wiki/Tattoo_You"))
    monkeypatch.setattr(db, "artist_context", lambda p: "")
    calls = []
    monkeypatch.setattr(
        db, "gemini", lambda prompt, key: calls.append(prompt) or ("Short. Listen for Start Me Up.", "m")
    )
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    argv = ["x", "--date", "2026-12-02", "--out-dir", str(tmp_path)]
    monkeypatch.setattr("sys.argv", argv)
    db.main()
    data = json.loads((tmp_path / "2026-12-02.json").read_text())
    assert data["albumId"] == "abc" and data["blurb"] == "Short. Listen for Start Me Up."
    assert data["source"].endswith("Tattoo_You") and "Tattoo You" in calls[0]
    db.main()  # second run: file exists -> no new request
    assert len(calls) == 1
