import datetime as dt
import io
import json
import urllib.error
import urllib.parse

import blurbs as db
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
        return {"candidates": [{"content": {"parts": [{"text": GOOD}]}}]}

    monkeypatch.setattr(db, "http_json", fake)
    monkeypatch.setattr(db, "MODELS", ["m1", "m2"])
    assert db.gemini("p", "key") == (GOOD, "m2")


GOOD = (
    "This 1999 record took the band from clubs to arenas with bigger hooks and a glossy new producer behind the desk. "
    "Listen for the title track, where the chorus lands like a stadium chant over chiming guitars."
)


def test_usable_rejects_cut_off_and_drafting_notes():
    assert db.usable(GOOD)
    assert not db.usable("Following their 1997 debut, the album cemented the band at the center of")
    assert not db.usable(GOOD + " Draft 1: Working.")
    assert not db.usable("Too short.")


@pytest.mark.parametrize(
    "cand",
    [
        {"content": {"parts": [{"text": GOOD[:80]}]}, "finishReason": "MAX_TOKENS"},
        {"content": {"parts": [{"text": "Tightening: Target: 40 - 55 words total."}]}},
    ],
)
def test_gemini_moves_on_from_unusable_output(monkeypatch, cand):
    replies = [{"candidates": [cand]}, {"candidates": [{"content": {"parts": [{"text": GOOD}]}}]}]
    monkeypatch.setattr(db, "http_json", lambda *a, **k: replies.pop(0))
    monkeypatch.setattr(db, "MODELS", ["m1", "m2"])
    assert db.gemini("p", "key") == (GOOD, "m2")


def test_gemini_skips_thought_parts(monkeypatch):
    parts = [{"text": "Draft 1: thinking", "thought": True}, {"text": GOOD}]
    monkeypatch.setattr(db, "http_json", lambda *a, **k: {"candidates": [{"content": {"parts": parts}}]})
    monkeypatch.setattr(db, "MODELS", ["m1"])
    assert db.gemini("p", "key") == (GOOD, "m1")


def test_gemini_raises_when_all_fail(monkeypatch):
    monkeypatch.setattr(db, "http_json", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    monkeypatch.setattr(db, "MODELS", ["m1"])
    with pytest.raises(RuntimeError):
        db.gemini("p", "key")


def _setup_main(tmp_path, monkeypatch, albums, argv):
    path = tmp_path / "collection.json"
    db.album_data.save(albums, path)
    monkeypatch.setattr(db.album_data, "COLLECTION", path)
    monkeypatch.setattr(db, "wikipedia_context", lambda t, p, y=None: ("ctx", f"https://en.wikipedia.org/wiki/{t}"))
    monkeypatch.setattr(db, "artist_context", lambda p: "")
    monkeypatch.setattr(db, "save_wiki_cache", lambda: None)
    calls = []
    monkeypatch.setattr(db, "gemini", lambda prompt, key: calls.append(prompt) or (GOOD, "m"))
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    monkeypatch.setattr("sys.argv", ["x", *argv])
    return calls


ALBUMS = [{"id": f"id{i}", "title": f"Album {i}", "performer": "Band", "releaseYear": "1981"} for i in range(3)]


def _blurbs():
    return {a["id"]: a.get("blurb") for a in db.album_data.load()}


def test_main_saves_every_missing_blurb_and_skips_existing(tmp_path, monkeypatch):
    calls = _setup_main(tmp_path, monkeypatch, ALBUMS, [])
    db.main()
    assert _blurbs() == {"id0": GOOD, "id1": GOOD, "id2": GOOD}
    a1 = db.album_data.load()[1]
    assert a1["blurbSource"].endswith("Album 1") and a1["blurbModel"] == "m"
    db.main()  # second run: every album has one -> no new requests
    assert len(calls) == 3


def test_main_limit_id_and_date(tmp_path, monkeypatch):
    calls = _setup_main(tmp_path, monkeypatch, ALBUMS, ["--limit", "1"])
    db.main()
    assert len(calls) == 1
    _setup_main(tmp_path, monkeypatch, ALBUMS, ["--id", "id2", "--date", "2026-12-03"])
    db.main()
    assert _blurbs() == {"id0": None, "id1": GOOD, "id2": GOOD}


def test_main_no_save_only_prints(tmp_path, monkeypatch, capsys):
    calls = _setup_main(tmp_path, monkeypatch, ALBUMS, ["--id", "id0", "--no-save"])
    db.main()
    assert len(calls) == 1 and _blurbs()["id0"] is None
    assert GOOD in capsys.readouterr().out


def test_main_keeps_going_after_a_failure(tmp_path, monkeypatch):
    _setup_main(tmp_path, monkeypatch, ALBUMS, ["--id", "id0", "--id", "id1"])

    def flaky(prompt, key):
        if "Album 0" in prompt:
            raise RuntimeError("overloaded")
        return GOOD, "m"

    monkeypatch.setattr(db, "gemini", flaky)
    db.main()
    assert _blurbs() == {"id0": None, "id1": GOOD, "id2": None}


def test_wikipedia_context_skips_disambiguation_and_prefers_the_release_year(monkeypatch):
    pages = {
        "Romeo & Juliet (Soundtrack album)": ("Romeo & Juliet may refer to: ...", "Romeo & Juliet"),
        "Romeo & Juliet (album)": (
            "Romeo + Juliet is a 1996 soundtrack album for the film. Soundtrack by various artists.",
            "Romeo + Juliet (soundtrack)",
        ),
        "Romeo & Juliet": (
            "Romeo and Juliet is a 1969 soundtrack album by Nino Rota for the film. Soundtrack.",
            "Romeo and Juliet (1968 film soundtrack)",
        ),
    }
    monkeypatch.setattr(db, "http_json", lambda url, *a, **k: {"query": {"search": []}})
    monkeypatch.setattr(db, "_extract", lambda page: pages.get(page, ("", page)))
    text, url = db.wikipedia_context("Romeo & Juliet (1969)", "Soundtrack", "1969")
    assert "Nino Rota" in text and "1968_film" in url
    _, url = db.wikipedia_context("Romeo & Juliet (1969)", "Soundtrack", "1970")  # no year match: first hit
    assert "1968_film" in url  # the 1996 "Romeo + Juliet" is a different title


def test_is_album_article_folds_accents():
    lead = "Homogenic is the third studio album by Icelandic singer Björk."
    assert db._is_album_article(lead, "Homogenic", "Bjork")


def test_is_album_article_rejects_the_title_track():
    song = "Back to Black is a song by English singer Amy Winehouse from her second studio album of the same name."
    assert not db._is_album_article(song, "Back to Black", "Amy Winehouse")
    album = "Back to Black is the second and final studio album by English singer Amy Winehouse."
    assert db._is_album_article(album, "Back to Black", "Amy Winehouse")


def test_retry_wait_uses_retry_after_capped():
    def err(h):
        return urllib.error.HTTPError("u", 429, "slow", h, None)

    assert db.retry_wait(err({"Retry-After": "25"}), 0) == 25
    assert db.retry_wait(err({"Retry-After": "9999"}), 0) == 120
    assert db.retry_wait(err({}), 1) == 20


def test_wikipedia_requests_are_cached_on_disk(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "WIKI_CACHE", tmp_path / "wiki.json")
    monkeypatch.setattr(db, "_wiki", None)
    monkeypatch.setattr(db, "_wiki_dirty", False)
    monkeypatch.setattr(db, "WIKI_GAP", 0)
    calls = []

    class Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def fake_urlopen(req, timeout):
        calls.append(req.full_url)
        return Resp(b'{"ok": 1}')

    monkeypatch.setattr(db.urllib.request, "urlopen", fake_urlopen)
    url = "https://en.wikipedia.org/w/api.php?x=1"
    assert db.http_json(url) == {"ok": 1} and db.http_json(url) == {"ok": 1}
    assert len(calls) == 1
    db.save_wiki_cache()
    assert json.loads((tmp_path / "wiki.json").read_text()) == {url: {"ok": 1}}
    db.http_json("https://generativelanguage.googleapis.com/x", {"a": 1})  # POSTs are never cached
    db.http_json("https://generativelanguage.googleapis.com/x", {"a": 1})
    assert len(calls) == 3


@pytest.mark.parametrize(
    "resolved,lead,title",
    [
        ("X 100pre Tour", "The X 100pre Tour was a concert tour by Bad Bunny.", "X 100PRE"),
        ("Definitely Maybe Tour", "The Definitely Maybe Tour was a tour by Oasis.", "Definitely Maybe"),
        ("Fleetwood Mac discography", "The discography of Fleetwood Mac includes albums.", "Fleetwood Mac"),
    ],
)
def test_rejects_tour_and_discography_pages(resolved, lead, title):
    assert db._is_other_article(resolved, lead, title)


def test_keeps_album_named_after_a_tour():
    lead = "Magical Mystery Tour is a record by the Beatles."
    assert not db._is_other_article("Magical Mystery Tour", lead, "Magical Mystery Tour")


def test_search_hit_with_squashed_title_is_tried(monkeypatch):
    pages = {"Doggystyle": "Doggystyle is the debut studio album by Snoop Doggy Dogg, released in 1993."}

    def fake(url, *a, **k):
        if "list=search" in url:
            return {"query": {"search": [{"title": "Snoop Dogg"}, {"title": "Doggystyle"}]}}
        title = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)["titles"][0]
        return {"query": {"pages": {"1": {"title": title, "extract": pages.get(title, "")}}}}

    monkeypatch.setattr(db, "http_json", fake)
    text, url = db.wikipedia_context("Doggy Style", "Snoop Doggy Dogg", "1993")
    assert url.endswith("/Doggystyle")


def test_is_album_article_needs_the_album_to_be_the_subject():
    lead = "The Big Day is the debut studio album by Chance the Rapper, after his mixtape Coloring Book."
    assert not db._is_album_article(lead, "Coloring Book", "Chance The Rapper")


def test_is_album_article_accepts_mixtapes_and_punctuated_artists():
    assert db._is_album_article("More Life is the fifth commercial mixtape by Drake.", "More Life", "Drake")
    lead = "Cosmic Thing is the fifth studio album by the B-52's."
    assert db._is_album_article(lead, "Cosmic Thing", "The B-52s")


def test_album_context_uses_the_override_page(monkeypatch, tmp_path):
    f = tmp_path / "wiki_overrides.json"
    f.write_text(json.dumps({"id1": "Lady Soul"}))
    monkeypatch.setattr(db, "WIKI_OVERRIDES", f)
    monkeypatch.setattr(db, "_extract", lambda page: (f"{page} is an album.", page))
    monkeypatch.setattr(db, "wikipedia_context", lambda *a: pytest.fail("searched despite an override"))
    text, url = db.album_context({"id": "id1", "title": "Aretha: Lady Soul", "performer": "Aretha Franklin"})
    assert text == "Lady Soul is an album." and url.endswith("/Lady_Soul")


def test_override_ids_are_real_albums():
    ids = {a["id"] for a in db.album_data.load()}
    assert set(db.wiki_overrides()) <= ids


def test_is_album_article_rejects_the_band_page():
    lead = "The Eagles are an American rock band formed in 1971. Their debut album was Eagles."
    assert not db._is_album_article(lead, "The Eagles", "The Eagles", "Eagles (band)")


def test_is_album_article_accepts_a_page_named_after_the_album():
    lead = "÷ (pronounced divide) is the third studio album by Ed Sheeran."
    assert db._is_album_article(lead, "÷", "Ed Sheeran", "÷ (album)")
    lead = "Led Zeppelin's untitled fourth studio album, commonly known as Led Zeppelin IV, is by the English band."
    assert db._is_album_article(lead, "Led Zeppelin IV", "Led Zeppelin", "Led Zeppelin IV")


def test_album_for_skips_excluded_like_the_app():
    albums = [{"id": "a"}, {"id": "b", "excluded": True}, {"id": "c"}]
    assert db.album_for(db.EPOCH, albums)["id"] == "a"
    assert db.album_for(db.EPOCH + dt.timedelta(days=1), albums)["id"] == "c"
    assert db.album_for(db.EPOCH + dt.timedelta(days=2), albums)["id"] == "a"
