#!/usr/bin/env python3
"""Write web/public/colors.json: two representative colors per album cover, for the page background.

Entry: album id -> ["#rrggbb", "#rrggbb"] (primary, secondary). The app darkens and blends them, so
these are the cover's own colors, picked to be characteristic rather than just the most common pixel.

    python3 scripts/album_colors.py            # every album with artwork that has no colors yet
    python3 scripts/album_colors.py --force    # recompute all

The daily job calls resolve() for the next few days' albums.
"""

import argparse
import colorsys
import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ALBUMS = ROOT / "web/public/albums.json"
OUT = ROOT / "web/public/colors.json"


def hex_color(rgb) -> str:
    return "#{:02x}{:02x}{:02x}".format(*(int(c) for c in rgb[:3]))


def palette(img: Image.Image, k: int = 6) -> list[tuple[tuple[int, int, int], int]]:
    """The cover's k main colors with pixel counts, most common first."""
    small = img.convert("RGB").resize((64, 64))
    q = small.quantize(colors=k, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    counts = sorted(q.getcolors(), reverse=True)
    return [(tuple(pal[i * 3 : i * 3 + 3]), n) for n, i in counts]


def pick_colors(swatches: list[tuple[tuple[int, int, int], int]]) -> list[str]:
    """Primary = common and colorful; secondary = the next notable color that differs from it.

    Pure blacks/whites/greys score low, so a red cover with a white border reads as red, but a
    black-and-white cover still gets its greys.
    """
    total = sum(n for _, n in swatches) or 1

    def score(sw):
        (r, g, b), n = sw
        _, light, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        usable = 1 - abs(light - 0.5) * 1.4  # penalize near-black and near-white
        return (n / total) * (0.25 + sat) * max(usable, 0.05)

    ranked = sorted(swatches, key=score, reverse=True)
    primary = ranked[0][0]

    def dist(a, b):
        return sum((x - y) ** 2 for x, y in zip(a, b, strict=True)) ** 0.5

    secondary = next((c for c, _ in ranked[1:] if dist(c, primary) > 60), ranked[min(1, len(ranked) - 1)][0])
    return [hex_color(primary), hex_color(secondary)]


def fetch_image(url: str) -> Image.Image:
    url = url.replace("600x600bb", "100x100bb")  # a thumbnail is plenty for colors
    req = urllib.request.Request(url, headers={"User-Agent": "album-a-day/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return Image.open(io.BytesIO(r.read()))


def colors_for(album: dict) -> list[str] | None:
    if not album.get("artwork"):
        return None
    try:
        return pick_colors(palette(fetch_image(album["artwork"])))
    except Exception as e:  # network or decode problem: skip, try again next run
        print(f"  colors: {album['title']} failed ({e})")
        return None


def resolve(albums: list, indices, force: bool = False, workers: int = 8) -> int:
    """Add colors for albums[i] (each i) missing from colors.json. Returns how many were added."""
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    todo = [albums[i] for i in indices if albums[i].get("artwork") and (force or albums[i]["id"] not in out)]
    with ThreadPoolExecutor(workers) as pool:
        results = list(pool.map(colors_for, todo))
    added = 0
    for a, c in zip(todo, results, strict=True):
        if c:
            out[a["id"]] = c
            added += 1
    if added:
        OUT.write_text(json.dumps(out, separators=(",", ":")))
    return added


def prune(albums: list) -> int:
    """Drop colors for albums no longer in albums.json (after a rebuild). Returns how many were dropped."""
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    ids = {a["id"] for a in albums}
    kept = {k: v for k, v in out.items() if k in ids}
    if len(kept) != len(out):
        OUT.write_text(json.dumps(kept, separators=(",", ":")))
    return len(out) - len(kept)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="recompute colors that already exist")
    ap.add_argument("--prune", action="store_true", help="only drop colors for albums no longer listed (no network)")
    args = ap.parse_args()
    albums = json.loads(ALBUMS.read_text())
    if args.prune:
        print(f"pruned {prune(albums)} colors for albums no longer in albums.json")
        return
    n = resolve(albums, range(len(albums)), force=args.force)
    print(f"added colors for {n} albums")


if __name__ == "__main__":
    main()
