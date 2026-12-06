import json

import album_data
import corrections as co


def test_apply_overrides_only_known_fields_and_keeps_the_id():
    albums = [{"id": "a", "title": "Dr. Dre -- 2001", "performer": "Dr. Dre", "releaseYear": "1999"}, {"id": "b"}]
    fixes = {"a": {"title": "2001", "releaseYear": "1999", "was": "note", "id": "zzz"}}
    assert co.apply(albums, fixes) == 1
    assert albums[0] == {"id": "a", "title": "2001", "performer": "Dr. Dre", "releaseYear": "1999"}
    assert co.apply(albums, fixes) == 0  # already applied


def test_load_missing_file_is_empty(tmp_path):
    assert co.load(tmp_path / "none.json") == {}


def test_main_saves_to_the_collection(tmp_path, monkeypatch):
    path = tmp_path / "collection.json"
    album_data.save([{"id": "a", "title": "Bjork"}], path)
    fixes = tmp_path / "corrections.json"
    fixes.write_text(json.dumps({"a": {"title": "Björk"}}))
    monkeypatch.setattr(album_data, "COLLECTION", path)
    monkeypatch.setattr(co, "CORRECTIONS", fixes)
    monkeypatch.setattr(co, "load", lambda path=fixes: json.loads(path.read_text()))
    co.main()
    assert album_data.load(path)[0]["title"] == "Björk"


def test_real_corrections_name_listed_albums():
    ids = {a["id"] for a in album_data.load()}
    fixes = co.load()
    assert fixes and set(fixes) <= ids
    assert all(set(f) <= {*co.FIELDS, "was"} for f in fixes.values())
