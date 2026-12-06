import json
import threading

import album_data as ad


def _collection(tmp_path, albums=None):
    path = tmp_path / "collection.json"
    ad.save(albums or [{"id": "a1", "title": "T1"}, {"id": "a2", "title": "T2"}], path)
    return path


def test_save_writes_one_album_per_line_and_load_reads_it_back(tmp_path):
    path = _collection(tmp_path)
    assert path.read_text() == '[\n{"id": "a1", "title": "T1"},\n{"id": "a2", "title": "T2"}\n]\n'
    assert ad.load(path) == [{"id": "a1", "title": "T1"}, {"id": "a2", "title": "T2"}]
    assert not path.with_suffix(".tmp").exists()


def test_load_missing_file_is_empty(tmp_path):
    assert ad.load(tmp_path / "nope.json") == []


def test_set_fields_sets_and_removes_fields_and_ignores_unknown_ids(tmp_path):
    path = _collection(tmp_path, [{"id": "a1", "title": "T1", "old": 1}, {"id": "a2", "title": "T2"}])
    ad.set_fields({"a1": {"topSong": "Song", "old": None}, "zz": {"topSong": "x"}}, path)
    assert ad.load(path) == [{"id": "a1", "title": "T1", "topSong": "Song"}, {"id": "a2", "title": "T2"}]


def test_update_rereads_the_file_so_other_writers_are_kept(tmp_path):
    path = _collection(tmp_path)
    stale = ad.load(path)  # a script loaded the albums a while ago
    ad.set_fields({"a2": {"colors": ["#000000", "#ffffff"]}}, path)  # meanwhile another script saved
    ad.set_fields({"a1": {"spotifyUrl": "https://open.spotify.com/album/x"}}, path)
    a1, a2 = ad.load(path)
    assert a1["spotifyUrl"] and a2["colors"] and "colors" not in stale[1]


def test_concurrent_updates_all_land(tmp_path):
    path = _collection(tmp_path, [{"id": f"a{i}"} for i in range(20)])
    threads = [threading.Thread(target=ad.set_fields, args=({f"a{i}": {"n": i}}, path)) for i in range(20)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert [a["n"] for a in ad.load(path)] == list(range(20))


def test_not_on_spotify(tmp_path):
    f = tmp_path / "nos.json"
    assert ad.not_on_spotify(f) == set()
    f.write_text(json.dumps({"a1": "Title — Artist"}))
    assert ad.not_on_spotify(f) == {"a1"}
