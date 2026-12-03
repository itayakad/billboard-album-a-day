import json

import daily_blurb
import validate_data as vd


def _album(i, **over):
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
        "artwork": None,
    }
    return {**a, **over}


def _write(tmp_path, albums, extra=None, songs=None, blurbs=None):
    (tmp_path / "albums.json").write_text(json.dumps(albums))
    (tmp_path / "extra_stats.json").write_text(json.dumps(extra or {}))
    (tmp_path / "top_songs.json").write_text(json.dumps(songs or {}))
    (tmp_path / "colors.json").write_text(json.dumps({}))
    (tmp_path / "blurbs").mkdir()
    for name, b in (blurbs or {}).items():
        (tmp_path / "blurbs" / name).write_text(b if isinstance(b, str) else json.dumps(b))
    return tmp_path


def test_word_limit_matches_daily_blurb():
    assert vd.MAX_BLURB_WORDS == daily_blurb.MAX_WORDS


def test_real_data_is_valid():
    assert vd.validate() == []


def test_valid_set_passes(tmp_path):
    pub = _write(
        tmp_path,
        [_album(1), _album(2, spotifyUrl="https://open.spotify.com/album/x")],
        extra={"id1": {"first": "1990-01-01", "last": "1991-01-01", "tracks": 10}},
        songs={"id1": "Song"},
        blurbs={
            "2026-12-02.json": {
                "date": "2026-12-02",
                "albumId": "id1",
                "blurb": "Fine. Listen for it.",
                "source": "https://en.wikipedia.org/wiki/X",
            }
        },
    )
    assert vd.validate(pub) == []


def test_catches_album_problems():
    errs = vd.check_albums([_album(1), _album(1, rank="2", artwork="http://x", spotifyUrl="https://evil")])
    joined = "\n".join(errs)
    assert "duplicate ids" in joined
    assert "'rank' missing or not int" in joined
    assert "artwork must be an https URL" in joined
    assert "spotifyUrl is not a Spotify link" in joined
    assert vd.check_albums([]) == ["albums.json: must be a non-empty list"]


def test_catches_stats_and_song_problems():
    ids = {"id1"}
    errs = vd.check_extra_stats({"nope": {}, "id1": {"first": "2000-01-01", "last": "1999-01-01", "tracks": 0}}, ids)
    assert any("unknown album id nope" in e for e in errs)
    assert any("first is after last" in e for e in errs)
    assert any("tracks must be a positive integer" in e for e in errs)
    errs = vd.check_top_songs({"id1": " ", "x": "Song"}, ids)
    assert any("non-empty string" in e for e in errs) and any("unknown album id x" in e for e in errs)


def test_catches_blurb_problems(tmp_path):
    long = " ".join(["word"] * 61)
    pub = _write(
        tmp_path,
        [_album(1)],
        blurbs={
            "2026-12-02.json": {"date": "2026-12-03", "albumId": "zzz", "blurb": long, "source": "https://x.com"},
            "2026-12-04.json": {"date": "2026-12-04", "albumId": "id1", "blurb": "**bold**"},
            "2026-12-05.json": "{broken",
        },
    )
    joined = "\n".join(vd.validate(pub))
    assert "date field doesn't match" in joined
    assert "unknown albumId" in joined
    assert "61 words" in joined
    assert "Wikipedia URL" in joined
    assert "contains markdown" in joined
    assert "2026-12-05.json: invalid JSON" in joined


def test_missing_albums_file(tmp_path):
    assert vd.validate(tmp_path) == ["albums.json: missing"]


def test_catches_color_problems():
    assert vd.check_colors({"id1": ["#aabbcc", "#000000"]}, {"id1"}) == []
    errs = vd.check_colors({"id1": ["red", "#000000"], "x": ["#000000"]}, {"id1"})
    assert any("two #rrggbb" in e for e in errs) and any("unknown album id x" in e for e in errs)
