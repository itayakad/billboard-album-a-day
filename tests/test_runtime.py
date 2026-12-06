import album_data
import runtime as rt


def test_pick_keeps_sane_and_long_non_deluxe_totals():
    assert rt.pick((45 * 60, 10), "Album", []) == (45 * 60, 10)
    assert rt.pick((134 * 60, 39), "Speakerboxxx/The Love Below", [(73 * 60, 20)]) == (134 * 60, 39)


def test_pick_swaps_deluxe_and_singles_for_the_shortest_full_deezer_edition():
    assert rt.pick((341 * 60, 114), "The Who Sell Out (Super Deluxe)", [(38 * 60, 13), (66 * 60, 26)]) == (38 * 60, 13)
    assert rt.pick((3 * 60, 1), "Single", [(20 * 60, 4), (62 * 60, 17)]) == (62 * 60, 17)  # 20 min is an EP
    assert rt.pick((3 * 60, 1), "Single", [(10 * 60, 3)]) is None


def _fake_get(responses):
    def get(url):
        return next((body for key, body in responses.items() if key in url), {})

    return get


def test_itunes_totals_track_lengths_per_album(monkeypatch):
    rt._itunes.clear()
    monkeypatch.setattr(rt.previews.time, "sleep", lambda s: None)
    monkeypatch.setattr(
        rt,
        "get",
        _fake_get(
            {
                "lookup": {
                    "results": [
                        {"wrapperType": "collection", "collectionId": 1, "collectionName": "A (Deluxe)"},
                        {"wrapperType": "track", "collectionId": 1, "trackTimeMillis": 1_500_000},
                        {"wrapperType": "track", "collectionId": 1, "trackTimeMillis": 1_200_400},
                    ]
                }
            }
        ),
    )
    rt.prefetch_itunes(["1", "2"])
    assert rt.itunes_seconds("1") == 2700 and rt.itunes_seconds("2") == 0
    assert rt._names["1"] == "A (Deluxe)" and rt._counts["1"] == 2


def test_main_saves_runtimes_and_applies_fixes(tmp_path, monkeypatch):
    col = tmp_path / "collection.json"
    album_data.save(
        [{"id": "a", "runtime": 1}, {"id": "b", "stats": {"tracks": 40, "first": "x"}}, {"id": "c"}, {"id": "d"}],
        col,
    )
    fixes = tmp_path / "fixes.json"
    fixes.write_text('{"c": {"runtime": null, "tracks": null}, "d": {"runtime": 600, "tracks": 3}}')
    monkeypatch.setattr(rt, "prefetch_itunes", lambda ids: None)
    monkeypatch.setattr(rt, "find", lambda a, o=None: {"b": (2400, 12), "c": (9999, 99)}.get(a["id"]))
    rt.main([], col, tmp_path / "none.json", fixes)
    out = album_data.load(col)
    assert [x.get("runtime") for x in out] == [1, 2400, None, 600]  # a already had one: skipped
    assert out[1]["stats"] == {"tracks": 12, "first": "x"}  # rest of stats kept
    assert out[2]["stats"]["tracks"] is None and out[3]["stats"]["tracks"] == 3


def test_main_clears_tracks_when_no_edition_is_found(tmp_path, monkeypatch):
    col = tmp_path / "collection.json"
    album_data.save([{"id": "a", "title": "T", "performer": "P", "stats": {"tracks": 1}}], col)
    monkeypatch.setattr(rt, "prefetch_itunes", lambda ids: None)
    monkeypatch.setattr(rt, "find", lambda a, o=None: None)
    rt.main([], col, tmp_path / "none.json", tmp_path / "nofixes.json")
    assert album_data.load(col)[0]["stats"]["tracks"] is None
