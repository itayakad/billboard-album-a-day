import json

import album_data
import blurbs
import validate_data as vd

BLURB = " ".join(["word"] * 30) + ". Listen for it."


def _album(i, **over):
    """A complete album: passes every check."""
    a = {
        "id": f"id{i}",
        "rank": i,
        "title": f"T{i}",
        "performer": "P",
        "peak": 1,
        "weeks_charted": 5,
        "appleUrl": "https://music.apple.com/x",
        "releaseYear": "1999",
        "spotifySearchUrl": "https://open.spotify.com/search/x",
        "artwork": "https://is1.mzstatic.com/x/600x600bb.jpg",
        "genre": "Rock",
        "spotifyUrl": "https://open.spotify.com/album/x",
        "topSong": "Song",
        "colors": ["#aabbcc", "#000000"],
        "stats": {"weeks_at_1": 0, "weeks_top10": 2, "first": "1990-01-01", "last": "1991-01-01", "tracks": 10},
        "blurb": BLURB,
        "blurbSource": "https://en.wikipedia.org/wiki/X",
        "preview": {"source": "itunes", "url": "https://audio-ssl.itunes.apple.com/x.m4a", "track": "Song"},
    }
    return {k: v for k, v in {**a, **over}.items() if v is not None}


def _write(tmp_path, albums):
    path = tmp_path / "collection.json"
    album_data.save(albums, path)
    return path


def test_word_limit_matches_blurb_script():
    assert vd.MAX_BLURB_WORDS == blurbs.MAX_WORDS


def test_real_data_is_valid():
    assert vd.validate() == []


def test_complete_albums_pass(tmp_path):
    assert vd.validate(_write(tmp_path, [_album(1), _album(2)])) == []


def test_catches_incomplete_albums(tmp_path):
    bare = _album(
        2,
        artwork=None,
        genre=None,
        spotifyUrl=None,
        topSong=None,
        colors=None,
        stats=None,
        blurb=None,
        blurbSource=None,
    )
    errs = vd.validate(_write(tmp_path, [_album(1), bare]))
    for what in ("a cover", "a genre", "a track count", "a Spotify album link", "a top song", "colors", "a blurb"):
        assert any(e.startswith(f"1 album(s) missing {what}") for e in errs), what
    assert all("id2 T2" in e for e in errs)


def test_catches_list_and_field_problems():
    errs = vd.check_list([_album(1), _album(1, rank="2", artwork="http://x", spotifyUrl="https://evil"), "x"])
    joined = "\n".join(errs)
    assert "duplicate ids" in joined
    assert "'rank' missing or not int" in joined
    assert "artwork must be an https URL" in joined
    assert "spotifyUrl is not a Spotify album link" in joined
    assert "collection.json[2]: must be an object" in joined
    assert vd.check_list([]) == ["collection.json: must be a non-empty list"]


def test_catches_stats_song_and_color_problems():
    bad_stats = {"first": "2000-01-01", "last": "1999-01-01", "tracks": 0}
    joined = "\n".join(vd.check_album(0, _album(1, stats=bad_stats, topSong=" ", colors=["red", "#000000"])))
    assert "stats.first is after stats.last" in joined
    assert "stats.tracks must be a positive integer" in joined
    assert "topSong must be a non-empty string" in joined
    assert "colors must be two #rrggbb colors" in joined
    assert "first/last must be YYYY-MM-DD" in "\n".join(vd.check_album(0, _album(1, stats={"first": "x"})))


def test_catches_blurb_problems():
    def errs(**over):
        return "\n".join(vd.check_album(0, _album(1, **over)))

    assert "61 words" in errs(blurb=" ".join(["word"] * 60) + " end.")
    assert "looks cut off" in errs(blurb="Too short.")
    assert "looks cut off" in errs(blurb=BLURB[:-1] + " and")
    assert "drafting notes" in errs(blurb=BLURB + " Tightening: Target: 40 words.")
    assert "contains markdown" in errs(blurb="**" + BLURB)
    assert "blurbSource must be a Wikipedia URL" in errs(blurbSource="https://x.com")
    assert "blurb is empty" in errs(blurb=" ")


def test_missing_or_broken_file(tmp_path):
    assert vd.validate(tmp_path / "collection.json") == ["collection.json: missing"]
    (tmp_path / "collection.json").write_text("[{broken")
    assert vd.validate(tmp_path / "collection.json")[0].startswith("collection.json: invalid JSON")


def test_not_on_spotify_albums_need_no_link(tmp_path):
    path = _write(tmp_path, [_album(1, spotifyUrl=None)])
    listed = tmp_path / "not_on_spotify.json"
    listed.write_text(json.dumps({"id1": "T1 — P"}))
    assert vd.validate(path) == []  # a test's collection uses the list next to it
    listed.write_text(json.dumps({"id1": "T1 — P", "zz": "Gone"}))
    assert vd.validate(path) == ["not_on_spotify.json: unknown album id zz"]
    assert any("Spotify album link" in e for e in vd.validate(path, tmp_path / "none.json"))


def test_excluded_flag_must_be_true():
    assert vd.check_album(0, _album(1, excluded=True)) == []
    assert "excluded must be true" in "\n".join(vd.check_album(0, _album(1, excluded=False)))


def test_daily_albums_need_a_valid_preview():
    assert "no preview clip" in "\n".join(vd.check_album(0, _album(1, preview=None)))
    assert vd.check_album(0, _album(1, preview=None, excluded=True)) == []
    assert vd.check_album(0, _album(1, preview={"source": "deezer", "deezerId": "12", "track": "S"})) == []
    bad = vd.check_album(0, _album(1, preview={"source": "deezer", "deezerId": "x", "track": "S"}))
    assert "preview must be" in "\n".join(bad)


def test_chart_run_shape():
    good = {"from": "2020-01-04", "to": "2020-02-01", "points": [3, None, 1], "weeks": [0, None, 4]}
    assert vd.check_album(0, _album(1, chart=good)) == []
    bad = vd.check_album(0, _album(1, chart={"from": "2020-01-04", "to": "2020-02-01", "points": [0], "weeks": [0]}))
    assert "chart must be" in "\n".join(bad)


def test_runtime_is_seconds():
    assert vd.check_album(0, _album(1, runtime=2700)) == []
    assert "runtime must be" in "\n".join(vd.check_album(0, _album(1, runtime=5)))


def test_track_count_may_be_deliberately_unknown():
    stats = {"weeks_at_1": 0, "weeks_top10": 2, "first": "1990-01-01", "last": "1991-01-01", "tracks": None}
    assert vd.check_album(0, _album(1, stats=stats)) == []
