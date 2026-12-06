#!/usr/bin/env python3
"""Fix album titles, artists and release years that come out wrong from the chart data.

Billboard credits and titles have quirks ("Dr. Dre -- 2001", "Bjork", "(Soundtrack)" suffixes), and
`releaseYear` is the album's Billboard debut year, which is a reissue year for albums that charted again
later (Rubber Soul shows 1981). `corrections.json` (hand-kept, `id -> {title, performer, releaseYear}`,
plus a `was` note) overrides those fields. Ids never change: they stay based on the chart title.

build_app_data.py applies it on every build; run this after editing the file:

    python3 scripts/corrections.py
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import album_data  # noqa: E402

CORRECTIONS = Path(__file__).resolve().parent / "corrections.json"
FIELDS = ("title", "performer", "releaseYear")


def load(path: Path = CORRECTIONS) -> dict:
    return json.loads(path.read_text()) if path.exists() else {}


def apply(albums: list, corrections: dict) -> int:
    """Set the corrected fields on each listed album, in place. Returns how many albums changed."""
    changed = 0
    for a in albums:
        fix = {k: v for k, v in (corrections.get(a.get("id")) or {}).items() if k in FIELDS}
        if any(a.get(k) != v for k, v in fix.items()):
            a.update(fix)
            changed += 1
    return changed


def main():
    corrections = load()
    n = [0]
    album_data.update(lambda by_id: n.__setitem__(0, apply(list(by_id.values()), corrections)))
    print(f"corrected {n[0]} albums")


if __name__ == "__main__":
    main()
