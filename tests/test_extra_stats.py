import extra_stats as es
import pandas as pd


def test_album_id_matches_build_app_data():
    import hashlib

    import build_app_data as bad

    assert (
        es.album_id("Rumours", "Fleetwood Mac")
        == hashlib.sha1(f"{bad.norm1('Rumours')}|{bad.norm1('Fleetwood Mac')}".encode()).hexdigest()[:10]
    )


def test_chart_stats_counts_and_span():
    df = pd.DataFrame(
        {
            "chart_week": ["1977-02-05", "1977-02-12", "1976-07-03", "2020-01-04"],  # 1976-07-03 is skipped
            "current_week": [1, 8, 1, 150],
            "title": ["Rumours"] * 4,
            "performer": ["Fleetwood Mac"] * 4,
        }
    )
    r = es.chart_stats(df).loc[es.album_id("Rumours", "Fleetwood Mac")]
    assert r.weeks_at_1 == 1 and r.weeks_top10 == 2
    assert str(r["first"].date()) == "1977-02-05" and str(r["last"].date()) == "2020-01-04"


def test_track_counts_and_build():
    cache = {
        "q": [{"collectionViewUrl": "https://music.apple.com/a/1?uo=4", "trackCount": 11}, {"x": 1}],
        "empty": None,
    }
    tracks = es.track_counts(cache)
    assert tracks == {"https://music.apple.com/a/1": 11}
    aid = es.album_id("Rumours", "Fleetwood Mac")
    stats = es.chart_stats(
        pd.DataFrame(
            {"chart_week": ["1977-02-05"], "current_week": [1], "title": ["Rumours"], "performer": ["Fleetwood Mac"]}
        )
    )
    albums = [{"id": aid, "appleUrl": "https://music.apple.com/a/1?uo=4"}, {"id": "missing"}]
    out = es.build(albums, stats, tracks)
    assert out == {aid: {"weeks_at_1": 1, "weeks_top10": 1, "first": "1977-02-05", "last": "1977-02-05", "tracks": 11}}


def test_build_keeps_the_known_track_count_when_itunes_has_none():
    aid = es.album_id("No Fences", "Garth Brooks")
    stats = es.chart_stats(
        pd.DataFrame(
            {"chart_week": ["1990-09-15"], "current_week": [3], "title": ["No Fences"], "performer": ["Garth Brooks"]}
        )
    )
    album = {"id": aid, "appleUrl": "https://music.apple.com/us/search?term=x", "stats": {"tracks": 10}}
    out = es.build([album], stats, {})
    assert out[aid]["tracks"] == 10
