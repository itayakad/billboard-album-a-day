import json

import album_data
import daily_exclusions as de
import pytest


def _write(tmp_path, albums, listed):
    col, lst = tmp_path / "collection.json", tmp_path / "daily_excluded.json"
    album_data.save(albums, col)
    lst.write_text(json.dumps(listed))
    return col, lst


def test_fields_sets_and_clears():
    albums = [{"id": "a"}, {"id": "b"}]
    assert de.fields(albums, {"a"}) == {"a": {"excluded": True}, "b": {"excluded": None}}


def test_main_marks_listed_and_unmarks_others_keeping_order(tmp_path):
    albums = [{"id": "a", "t": 1}, {"id": "b", "excluded": True}, {"id": "c"}]
    col, lst = _write(tmp_path, albums, {"c": "C — X (reason)"})
    de.main(col, lst)
    out = album_data.load(col)
    assert [a["id"] for a in out] == ["a", "b", "c"]
    assert [a.get("excluded") for a in out] == [None, None, True]
    assert out[0]["t"] == 1


def test_main_rejects_unknown_ids(tmp_path):
    col, lst = _write(tmp_path, [{"id": "a"}], {"zz": "?"})
    with pytest.raises(SystemExit):
        de.main(col, lst)


def test_load_ids_missing_file(tmp_path):
    assert de.load_ids(tmp_path / "nope.json") == set()
