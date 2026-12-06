"""web/public/collection.json: the one data file. Every album, in schedule order, with everything the app
shows about it. The app loads only this file.

Who writes which fields:
  build_app_data.py   id, rank, title, performer, peak, weeks_charted, weeks_top100, artwork, appleUrl,
                      releaseYear, genre, spotifySearchUrl (keeps every other field of albums already in it)
  missing_art.py      artwork, genre, stats.tracks for albums iTunes didn't match
  spotify_ids.py      spotifyUrl
  extra_stats.py      stats {weeks_at_1, weeks_top10, first, last, tracks}
  top_songs.py        topSong
  album_colors.py     colors [primary, secondary]
  blurbs.py           blurb, blurbSource, blurbModel
  runtime.py          runtime (seconds, the Length stat; fixes in runtime_overrides.json)
  chart_history.py    chart {from, to, points} (Billboard run for the sparkline)
  previews.py         preview {source, track, url | deezerId} (snippet-game clip)
  daily_exclusions.py excluded (true: never an album of the day; see scripts/daily_excluded.json)

Scripts save through update(), which locks the file, re-reads it and applies only that script's change, so
two scripts running at once (a slow blurb run and a Spotify backfill, say) never overwrite each other.
"""

import contextlib
import fcntl
import json
from collections.abc import Callable
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COLLECTION = ROOT / "web/public/collection.json"
# Hand-kept: albums with no Spotify release (id -> "Title — Artist"). They keep the Spotify search link.
NOT_ON_SPOTIFY = ROOT / "scripts/not_on_spotify.json"


def render(albums: list) -> str:
    """One album per line: a data change shows up as a one-line diff."""
    return "[\n" + ",\n".join(json.dumps(a, ensure_ascii=False) for a in albums) + "\n]\n"


def load(path: Path | None = None) -> list:
    path = path or COLLECTION
    return json.loads(path.read_text()) if path.exists() else []


def save(albums: list, path: Path | None = None):
    path = path or COLLECTION
    tmp = path.with_suffix(".tmp")
    tmp.write_text(render(albums))
    tmp.replace(path)  # atomic: a reader never sees a half-written file


@contextlib.contextmanager
def _locked(path: Path):
    lock = path.with_suffix(".lock")
    with open(lock, "w") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(f, fcntl.LOCK_UN)


def update(change: Callable[[dict], None], path: Path | None = None) -> list:
    """Apply `change` to the latest collection and save it. `change` gets {id: album dict} and edits the
    dicts in place (only the fields its script owns). Returns the saved list."""
    path = path or COLLECTION
    with _locked(path):
        albums = load(path)
        change({a["id"]: a for a in albums})
        save(albums, path)
    return albums


def set_fields(fields: dict, path: Path | None = None) -> list:
    """update() for the common case: {album id: {field: value}}. A None value removes the field; ids not
    in the collection are ignored."""

    def change(by_id):
        for i, new in fields.items():
            a = by_id.get(i)
            if a is None:
                continue
            for k, v in new.items():
                if v is None:
                    a.pop(k, None)
                else:
                    a[k] = v

    return update(change, path)


def not_on_spotify(path: Path | None = None) -> set:
    path = path or NOT_ON_SPOTIFY
    return set(json.loads(path.read_text())) if path.exists() else set()
