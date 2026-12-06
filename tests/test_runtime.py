import album_data
import runtime as rt


def test_pick_keeps_sane_and_long_non_deluxe_totals():
    assert rt.pick(45 * 60, "Album", []) == 45 * 60
    assert rt.pick(134 * 60, "Speakerboxxx/The Love Below", [73 * 60]) == 134 * 60


def test_pick_swaps_deluxe_and_singles_for_the_shortest_full_deezer_edition():
    assert rt.pick(341 * 60, "The Who Sell Out (Super Deluxe)", [38 * 60, 66 * 60]) == 38 * 60
    assert rt.pick(3 * 60, "Single", [20 * 60, 62 * 60]) == 62 * 60  # 20 min is an EP
    assert rt.pick(3 * 60, "Single", [10 * 60]) is None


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
    assert rt._names["1"] == "A (Deluxe)"


def test_main_saves_runtimes_and_applies_fixes(tmp_path, monkeypatch):
    col = tmp_path / "collection.json"
    album_data.save([{"id": "a", "runtime": 1}, {"id": "b"}, {"id": "c"}], col)
    fixes = tmp_path / "fixes.json"
    fixes.write_text('{"c": {"runtime": null, "note": "unsure"}}')
    monkeypatch.setattr(rt, "prefetch_itunes", lambda ids: None)
    monkeypatch.setattr(rt, "find", lambda a, o=None: {"b": 2400, "c": 9999}.get(a["id"]))
    rt.main([], col, tmp_path / "none.json", fixes)
    assert [x.get("runtime") for x in album_data.load(col)] == [1, 2400, None]
