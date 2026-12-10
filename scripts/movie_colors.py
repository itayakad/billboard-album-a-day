#!/usr/bin/env python3
"""Two page-background colors for each movie, from its poster: the same picker as the albums
(album_colors.palette / pick_colors). Writes movies/colors.json ({film_id: ["#rrggbb", "#rrggbb"]});
build_movie_data.py adds them to movies.json as `colors`.

    python3 scripts/movie_colors.py [--force]
"""

import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import album_colors  # noqa: E402

MOVIES = ROOT / "movies"
OUT = MOVIES / "colors.json"
IMG = "https://image.tmdb.org/t/p/w92"


def colors_for(poster_path: str) -> list[str] | None:
    try:
        return album_colors.pick_colors(album_colors.palette(album_colors.fetch_image(IMG + poster_path)))
    except Exception as e:  # network or decode problem: skip, a re-run picks it up
        print(f"  {poster_path}: failed ({e})", file=sys.stderr)
        return None


def resolve(media: dict, out: dict, force: bool = False, workers: int = 8) -> int:
    """Add colors to `out` for each film in `media` with a poster (and none yet). Returns how many were added."""
    todo = [(fid, m["poster"]) for fid, m in media.items() if m.get("poster") and (force or fid not in out)]
    with ThreadPoolExecutor(workers) as pool:
        found = list(pool.map(lambda t: colors_for(t[1]), todo))
    added = {fid: c for (fid, _), c in zip(todo, found, strict=True) if c}
    out.update(added)
    return len(added)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="recompute colors that already exist")
    a = ap.parse_args()
    media = json.loads((MOVIES / "media.json").read_text())
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    n = resolve(media, out, a.force)
    OUT.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")
    print(f"added colors for {n} movies ({len(out)} total)")


if __name__ == "__main__":
    main()
