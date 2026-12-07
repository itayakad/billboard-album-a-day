#!/usr/bin/env python3
"""Check web/public/collection.json before it's committed or deployed. Exits 1 and lists problems if any.

Checks it's a valid list of albums with the expected fields and types, unique ids and ranks, blurbs short
enough to fit the panel (and not cut off), and that every album is complete (cover, genre, track count,
Spotify link, top song, colors and blurb), since nothing fills gaps later.

    python3 scripts/validate_data.py
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COLLECTION = ROOT / "web/public/collection.json"
NOT_ON_SPOTIFY = ROOT / "scripts/not_on_spotify.json"
MAX_BLURB_WORDS = 60  # keep in sync with blurbs.MAX_WORDS
MIN_BLURB_WORDS = 25  # keep in sync with blurbs.usable
REQUIRED = {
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


def check_album(i: int, a) -> list[str]:
    """Types and formats of one album's fields (whichever it has)."""
    at = f"collection.json[{i}]"
    if not isinstance(a, dict):
        return [f"{at}: must be an object"]
    errors = [
        f"{at}: '{field}' missing or not {kind.__name__}"
        for field, kind in REQUIRED.items()
        if not isinstance(a.get(field), kind)
    ]
    at = f"{at} {a.get('id')}"
    if a.get("artwork") is not None and not str(a["artwork"]).startswith("https://"):
        errors.append(f"{at}: artwork must be an https URL or null")
    if "spotifyUrl" in a and not str(a["spotifyUrl"]).startswith("https://open.spotify.com/album/"):
        errors.append(f"{at}: spotifyUrl is not a Spotify album link")
    if "excluded" in a and a["excluded"] is not True:
        errors.append(f"{at}: excluded must be true when present")
    if "runtime" in a and not (isinstance(a["runtime"], int) and 60 <= a["runtime"] <= 6 * 3600):
        errors.append(f"{at}: runtime must be seconds (1 min to 6 hrs)")
    c = a.get("chart")
    if c is not None and not (
        isinstance(c, dict)
        and isinstance(c.get("points"), list)
        and c["points"]
        and all(x is None or (isinstance(x, int) and 1 <= x <= 200) for x in c["points"])
        and all(isinstance(c.get(k), str) and len(c[k]) == 10 for k in ("from", "to"))
        and isinstance(c.get("weeks"), list)
        and len(c["weeks"]) == len(c["points"])
        and all((w is None) == (p is None) for w, p in zip(c["weeks"], c["points"], strict=True))
    ):
        errors.append(
            f"{at}: chart must be {{from, to, points: [1-200 or null, ...], weeks: same length, null where points are}}"
        )
    p = a.get("preview")
    if p is not None:
        ok_itunes = (
            p.get("source") == "itunes" and str(p.get("url", "")).startswith("https://")
            if isinstance(p, dict)
            else False
        )
        ok_deezer = isinstance(p, dict) and p.get("source") == "deezer" and str(p.get("deezerId", "")).isdigit()
        if not (isinstance(p, dict) and (ok_itunes or ok_deezer) and isinstance(p.get("track"), str)):
            errors.append(f"{at}: preview must be an iTunes clip (https url) or a Deezer track id, with a track name")
    elif not a.get("excluded"):
        errors.append(f"{at}: no preview clip (needed for the game); add one or list it in daily_excluded.json")
    if "topSong" in a and not (isinstance(a["topSong"], str) and a["topSong"].strip()):
        errors.append(f"{at}: topSong must be a non-empty string")
    c = a.get("colors")
    if c is not None and not (isinstance(c, list) and len(c) == 2 and all(HEX_RE.match(str(x)) for x in c)):
        errors.append(f"{at}: colors must be two #rrggbb colors")
    s = a.get("stats")
    if s is not None:
        if not isinstance(s, dict):
            errors.append(f"{at}: stats must be an object")
        else:
            if not all(DATE_RE.match(str(s.get(k, ""))) for k in ("first", "last")):
                errors.append(f"{at}: stats.first/last must be YYYY-MM-DD")
            elif s["first"] > s["last"]:
                errors.append(f"{at}: stats.first is after stats.last")
            if s.get("tracks") is not None and not (isinstance(s["tracks"], int) and s["tracks"] > 0):
                errors.append(f"{at}: stats.tracks must be a positive integer (or null: unknown, shown as –)")
    errors += check_blurb(at, a)
    return errors


def check_blurb(at: str, a: dict) -> list[str]:
    if "blurb" not in a:
        return []
    text = a["blurb"]
    if not isinstance(text, str) or not text.strip():
        return [f"{at}: blurb is empty"]
    errors = []
    n = len(text.split())
    if n > MAX_BLURB_WORDS:
        errors.append(f"{at}: blurb is {n} words (max {MAX_BLURB_WORDS})")
    if n < MIN_BLURB_WORDS or not re.search(r"[.!?][\"')”]?$", text):
        errors.append(f"{at}: blurb looks cut off (under {MIN_BLURB_WORDS} words or no final period)")
    if re.search(r"(?i)\b(draft \d|word count|target:|tightening)\b", text):
        errors.append(f"{at}: blurb contains the model's drafting notes")
    if re.search(r"[*#`]", text):
        errors.append(f"{at}: blurb contains markdown")
    src = a.get("blurbSource")
    if src is not None and not str(src).startswith("https://en.wikipedia.org/"):
        errors.append(f"{at}: blurbSource must be a Wikipedia URL or null")
    return errors


def check_list(albums) -> list[str]:
    if not isinstance(albums, list) or not albums:
        return ["collection.json: must be a non-empty list"]
    errors = []
    ids = [a.get("id") for a in albums if isinstance(a, dict)]
    if len(ids) != len(set(ids)):
        errors.append("collection.json: duplicate ids")
    ranks = [a.get("rank") for a in albums if isinstance(a, dict)]
    if len(ranks) != len(set(ranks)):
        errors.append("collection.json: duplicate ranks")
    for i, a in enumerate(albums):
        errors += check_album(i, a)
    return errors


def check_complete(albums: list, no_spotify: set = frozenset()) -> list[str]:
    """Every album needs all its data up front: list what's missing, one line per kind.
    Albums in scripts/not_on_spotify.json (`no_spotify`) don't need a Spotify link."""
    needs = {
        "a cover (artwork)": lambda a: a.get("artwork"),
        "a genre": lambda a: a.get("genre"),
        # null = deliberately unknown (runtime.py couldn't find the real edition), shown as "–"
        "a track count (stats.tracks)": lambda a: "tracks" in (a.get("stats") or {}),
        "a Spotify album link (spotifyUrl)": lambda a: a.get("spotifyUrl") or a.get("id") in no_spotify,
        "a top song (topSong)": lambda a: a.get("topSong"),
        "colors": lambda a: a.get("colors"),
        "a blurb": lambda a: a.get("blurb"),
    }
    errors = []
    for what, has in needs.items():
        missing = [a for a in albums if isinstance(a, dict) and not has(a)]
        if missing:
            sample = ", ".join(f"{a.get('id')} {a.get('title')}" for a in missing[:5])
            errors.append(f"{len(missing)} album(s) missing {what}: {sample}{' …' if len(missing) > 5 else ''}")
    return errors


def check_not_on_spotify(no_spotify: set, ids: set) -> list[str]:
    return [f"not_on_spotify.json: unknown album id {k}" for k in sorted(no_spotify - ids)]


def validate(collection: Path = COLLECTION, not_on_spotify: Path | None = None) -> list[str]:
    # The hand-kept list lives in scripts/; a test's own collection uses a copy next to it (or none).
    if not_on_spotify is None:
        not_on_spotify = NOT_ON_SPOTIFY if collection == COLLECTION else collection.with_name("not_on_spotify.json")
    try:
        albums = json.loads(collection.read_text())
    except FileNotFoundError:
        return ["collection.json: missing"]
    except json.JSONDecodeError as e:
        return [f"collection.json: invalid JSON ({e})"]
    errors = check_list(albums)
    if not isinstance(albums, list):
        return errors
    albums = [a for a in albums if isinstance(a, dict)]
    no_spotify = set(json.loads(not_on_spotify.read_text())) if not_on_spotify.exists() else set()
    errors += check_not_on_spotify(no_spotify, {a.get("id") for a in albums})
    errors += check_complete(albums, no_spotify)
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
