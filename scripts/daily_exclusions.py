"""Mark albums that can't be an album of the day: sets `excluded: true` on every album listed in
scripts/daily_excluded.json (hand-kept: id -> "Title — Artist (reason)") and removes the flag from the rest.

Excluded albums stay in collection.json and in All Albums; the app skips them in the daily schedule.
Today the list is albums with no audio preview anywhere, which the snippet game needs.

    python3 scripts/daily_exclusions.py
"""

import json
from pathlib import Path

import album_data

DAILY_EXCLUDED = album_data.ROOT / "scripts/daily_excluded.json"


def load_ids(path: Path | None = None) -> set:
    path = path or DAILY_EXCLUDED
    return set(json.loads(path.read_text())) if path.exists() else set()


def fields(albums: list, excluded: set) -> dict:
    """{id: {"excluded": True}} for listed albums, {id: {"excluded": None}} (remove) for the rest."""
    return {a["id"]: {"excluded": True if a["id"] in excluded else None} for a in albums}


def main(collection: Path | None = None, listed: Path | None = None):
    excluded = load_ids(listed)
    albums = album_data.load(collection)
    unknown = excluded - {a["id"] for a in albums}
    if unknown:
        raise SystemExit(f"daily_excluded.json: unknown album ids {sorted(unknown)}")
    album_data.set_fields(fields(albums, excluded), collection)
    print(f"{len(excluded)} albums excluded from the daily schedule")


if __name__ == "__main__":
    main()
