#!/usr/bin/env python3
"""Check the app's data files before they're committed or deployed. Exits 1 and lists problems if any.

Checks web/public/albums.json, extra_stats.json, top_songs.json and blurbs/*.json: valid JSON, expected
fields and types, ids that match albums.json, and blurbs short enough to fit the panel.

    python3 scripts/validate_data.py
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "web/public"
MAX_BLURB_WORDS = 60  # keep in sync with daily_blurb.MAX_WORDS
ALBUM_FIELDS = {
    "id": str,
    "rank": int,
    "title": str,
    "performer": str,
    "peak": int,
    "weeks_charted": int,
    "appleUrl": str,
    "releaseYear": str,
    "spotifySearchUrl": str,
}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
HEX_RE = re.compile(r"^#[0-9a-f]{6}$", re.I)


def check_albums(albums) -> list[str]:
    errors = []
    if not isinstance(albums, list) or not albums:
        return ["albums.json: must be a non-empty list"]
    ids = [a.get("id") for a in albums]
    if len(set(ids)) != len(ids):
        errors.append("albums.json: duplicate ids")
    ranks = [a.get("rank") for a in albums]
    if len(set(ranks)) != len(ranks):
        errors.append("albums.json: duplicate ranks")
    for i, a in enumerate(albums):
        for field, kind in ALBUM_FIELDS.items():
            if not isinstance(a.get(field), kind):
                errors.append(f"albums.json[{i}]: '{field}' missing or not {kind.__name__}")
        if a.get("artwork") is not None and not str(a["artwork"]).startswith("https://"):
            errors.append(f"albums.json[{i}]: artwork must be an https URL or null")
        if "spotifyUrl" in a and not str(a["spotifyUrl"]).startswith("https://open.spotify.com/"):
            errors.append(f"albums.json[{i}]: spotifyUrl is not a Spotify link")
    return errors


def check_extra_stats(extra, ids: set) -> list[str]:
    if not isinstance(extra, dict):
        return ["extra_stats.json: must be an object"]
    errors = []
    for k, v in extra.items():
        if k not in ids:
            errors.append(f"extra_stats.json: unknown album id {k}")
            continue
        if not (DATE_RE.match(str(v.get("first", ""))) and DATE_RE.match(str(v.get("last", "")))):
            errors.append(f"extra_stats.json[{k}]: first/last must be YYYY-MM-DD")
        elif v["first"] > v["last"]:
            errors.append(f"extra_stats.json[{k}]: first is after last")
        if "tracks" in v and (not isinstance(v["tracks"], int) or v["tracks"] < 1):
            errors.append(f"extra_stats.json[{k}]: tracks must be a positive integer")
    return errors


def check_top_songs(songs, ids: set) -> list[str]:
    if not isinstance(songs, dict):
        return ["top_songs.json: must be an object"]
    errors = []
    for k, v in songs.items():
        if k not in ids:
            errors.append(f"top_songs.json: unknown album id {k}")
        if not isinstance(v, str) or not v.strip():
            errors.append(f"top_songs.json[{k}]: song must be a non-empty string")
    return errors


def check_colors(colors, ids: set) -> list[str]:
    if not isinstance(colors, dict):
        return ["colors.json: must be an object"]
    errors = []
    for k, v in colors.items():
        if k not in ids:
            errors.append(f"colors.json: unknown album id {k}")
        if not (isinstance(v, list) and len(v) == 2 and all(isinstance(c, str) and HEX_RE.match(c) for c in v)):
            errors.append(f"colors.json[{k}]: must be two #rrggbb colors")
    return errors


def check_blurb(name: str, b, ids: set) -> list[str]:
    errors = []
    if not isinstance(b, dict):
        return [f"blurbs/{name}: must be an object"]
    if b.get("date") != name.removesuffix(".json"):
        errors.append(f"blurbs/{name}: date field doesn't match the file name")
    if b.get("albumId") not in ids:
        errors.append(f"blurbs/{name}: unknown albumId")
    text = b.get("blurb")
    if not isinstance(text, str) or not text.strip():
        errors.append(f"blurbs/{name}: blurb is empty")
    else:
        if len(text.split()) > MAX_BLURB_WORDS:
            errors.append(f"blurbs/{name}: blurb is {len(text.split())} words (max {MAX_BLURB_WORDS})")
        if re.search(r"[*#`]", text):
            errors.append(f"blurbs/{name}: blurb contains markdown")
    if b.get("source") is not None and not str(b["source"]).startswith("https://en.wikipedia.org/"):
        errors.append(f"blurbs/{name}: source must be a Wikipedia URL or null")
    return errors


def _load(path: Path, public: Path, errors: list):
    try:
        return json.loads(path.read_text())
    except FileNotFoundError:
        errors.append(f"{path.relative_to(public)}: missing")
    except json.JSONDecodeError as e:
        errors.append(f"{path.relative_to(public)}: invalid JSON ({e})")
    return None


def validate(public: Path = PUBLIC) -> list[str]:
    errors: list[str] = []
    albums = _load(public / "albums.json", public, errors)
    if albums is None:
        return errors
    errors += check_albums(albums)
    ids = {a.get("id") for a in albums if isinstance(a, dict)}
    extra = _load(public / "extra_stats.json", public, errors)
    if extra is not None:
        errors += check_extra_stats(extra, ids)
    songs = _load(public / "top_songs.json", public, errors)
    if songs is not None:
        errors += check_top_songs(songs, ids)
    colors = _load(public / "colors.json", public, errors)
    if colors is not None:
        errors += check_colors(colors, ids)
    for f in sorted((public / "blurbs").glob("*.json")):
        b = _load(f, public, errors)
        if b is not None:
            errors += check_blurb(f.name, b, ids)
    return errors


def main():
    errors = validate()
    if errors:
        print(f"{len(errors)} data problem(s):")
        for e in errors[:50]:
            print("  -", e)
        sys.exit(1)
    print("data OK")


if __name__ == "__main__":
    main()
