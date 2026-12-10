#!/usr/bin/env python3
"""Poster and five scene stills from TMDB for every catalogue movie (the weekend scene game and the Profile).

Reads movies/catalogue.csv (rank_movies.py) and the IMDb ids in movies/rankings.csv; writes movies/media.json:

    {film_id: {"tmdb_id": 278, "poster": "/abc.jpg", "stills": ["/1.jpg", ..., "/5.jpg"], "runtime": 142,
               "director": "Frank Darabont", "genres": ["Drama", "Crime"]}}

Paths are TMDB image paths: the app builds URLs as https://image.tmdb.org/t/p/<size><path>.

Stills: up to 20 backdrops (textless first) go to Gemini as thumbnails, which keeps only real film frames (no posters,
promo collages, art or near-duplicates) and orders 5 from hardest to easiest to guess, the iconic shot last
(--no-vision: TMDB popularity order instead). Also runtime, director and genres. Films that already have media
are skipped (--force redoes them). Keys in .env: TMDB_API_KEY (IMDB_API_KEY also accepted) and GEMINI_API_KEY.

Uses the TMDB API (free for non-commercial use; the app must credit TMDB).

    python3 scripts/tmdb_media.py [--limit N] [--force]
"""

import argparse
import base64
import json
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blurbs import MODELS, http_json  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MOVIES = ROOT / "movies"
OUT = MOVIES / "media.json"
API = "https://api.themoviedb.org/3"
STILLS = 5

_env = ROOT / ".env"
if _env.exists():
    for line in _env.read_text().splitlines():
        k, sep, v = line.partition("=")
        if sep and not line.lstrip().startswith("#"):
            os.environ.setdefault(k.strip(), v.strip().strip("\"'"))


def api_key() -> str:
    key = os.environ.get("TMDB_API_KEY") or os.environ.get("IMDB_API_KEY")
    if not key:
        sys.exit("TMDB_API_KEY missing from .env")
    return key


def get(path: str, **params) -> dict:
    """GET a TMDB API path; {} when it fails after retries (or the film isn't there)."""
    url = f"{API}{path}?" + urllib.parse.urlencode({"api_key": api_key(), **params})
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "album-a-day/1.0"})
            return json.load(urllib.request.urlopen(req, timeout=30))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return {}
            time.sleep(2 * (attempt + 1))
        except Exception:
            time.sleep(2 * (attempt + 1))
    return {}


def tmdb_id(imdb_id: str | None, title: str, year: int) -> int | None:
    """TMDB id from the IMDb id; a title + year search when there's no IMDb id."""
    if isinstance(imdb_id, str) and imdb_id:
        hits = get(f"/find/{imdb_id}", external_source="imdb_id").get("movie_results", [])
        if hits:
            return hits[0]["id"]
    for y in (year, year - 1, year + 1):
        hits = get("/search/movie", query=title, year=y).get("results", [])
        if hits:
            return hits[0]["id"]
    return None


def popularity(img: dict) -> float:
    """TMDB image score: users' votes, weighted by how many voted."""
    return (img.get("vote_average") or 0) * math.log1p(img.get("vote_count") or 0)


def pick_stills(backdrops: list[dict], n: int = STILLS) -> list[str]:
    """Up to n backdrop paths, least to most popular, the most popular (the iconic shot) last.

    Only textless backdrops (no language) unless there are too few. The other picks are spread evenly over the
    next 20 most popular, so the early stills are real scenes but not the famous ones.
    """
    textless = [b for b in backdrops if b.get("iso_639_1") in (None, "", "xx")]
    pool = textless if len(textless) >= n else textless + [b for b in backdrops if b not in textless]
    pool = sorted(pool, key=popularity, reverse=True)
    if len(pool) <= n:
        return [b["file_path"] for b in reversed(pool)]
    rest = pool[1:21]
    step = (len(rest) - 1) / (n - 2) if n > 2 else 0
    picks = [pool[0]] + [rest[round(i * step)] for i in range(n - 1)]
    picks = sorted(dict((b["file_path"], b) for b in picks).values(), key=popularity)  # dedupe, least popular first
    return [b["file_path"] for b in picks]


def pick_poster(posters: list[dict]) -> str | None:
    """The most popular English poster, else the most popular of any language."""
    en = [p for p in posters if p.get("iso_639_1") == "en"]
    best = sorted(en or posters, key=popularity, reverse=True)
    return best[0]["file_path"] if best else None


CANDIDATES = 20
THUMB = "https://image.tmdb.org/t/p/w300"
PICK_PROMPT = """These are {n} images from TMDB for the movie {title} ({year}), numbered 0 to {last} in order.
They are for a game where players guess the movie from up to 5 stills, shown one at a time.

Pick 5 images and order them from hardest to easiest to guess:
- Only real frames from the film. Never pick posters, promotional collages, artwork, fan art, character
  composites, behind-the-scenes photos, or anything with text, titles or logos on it.
- No two of the same moment or nearly the same shot.
- Image 1 should be a genuine scene that doesn't give the movie away (a setting, a wide shot, a minor moment).
- Each next image a little easier; image 5 the most recognizable moment or the star in an iconic scene.

Answer with only a JSON list of the 5 image numbers in that order, e.g. [7, 2, 11, 0, 4].
If fewer than 5 images qualify, list only those that do."""


def candidates(backdrops: list[dict], n: int = CANDIDATES) -> list[dict]:
    """Up to n backdrops for the vision pick: textless ones first, most popular first."""
    textless = [b for b in backdrops if b.get("iso_639_1") in (None, "", "xx")]
    other = [b for b in backdrops if b not in textless]
    return (sorted(textless, key=popularity, reverse=True) + sorted(other, key=popularity, reverse=True))[:n]


def parse_pick(text: str, n: int) -> list[int]:
    """The model's JSON list of image numbers: valid, unique, in order, at most 5."""
    m = re.search(r"\[[\d,\s]*\]", text)
    out: list[int] = []
    for i in json.loads(m.group(0)) if m else []:
        if isinstance(i, int) and 0 <= i < n and i not in out:
            out.append(i)
    return out[:STILLS]


def gemini_pick(images: list[bytes], title: str, year: int) -> list[int]:
    """Ask Gemini which of the thumbnails are real scenes, ordered hardest to easiest."""
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        sys.exit("GEMINI_API_KEY missing from .env")
    parts = [{"text": PICK_PROMPT.format(n=len(images), last=len(images) - 1, title=title, year=year)}]
    for i, img in enumerate(images):
        parts += [
            {"text": f"Image {i}:"},
            {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(img).decode()}},
        ]
    last = None
    for model in MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            res = http_json(url, {"contents": [{"parts": parts}], "generationConfig": {"temperature": 0.2}},
                            headers={"x-goog-api-key": key})  # fmt: skip
            text = "".join(p.get("text", "") for p in res["candidates"][0]["content"]["parts"] if not p.get("thought"))
            pick = parse_pick(text, len(images))
            if pick:
                return pick
            raise RuntimeError(f"no pick in {text[:80]!r}")
        except Exception as e:  # try the next model name
            last = e
            print(f"  {model} failed: {e}", file=sys.stderr)
    raise RuntimeError(f"All Gemini models failed: {last}")


def thumb(path: str) -> bytes:
    req = urllib.request.Request(THUMB + path, headers={"User-Agent": "album-a-day/1.0"})
    return urllib.request.urlopen(req, timeout=30).read()


def pick_trailer(videos: list[dict]) -> str | None:
    """YouTube key of the movie's trailer: an official English trailer first, else any trailer, else a teaser."""
    yt = [v for v in videos if v.get("site") == "YouTube" and v.get("key")]

    def rank(v: dict) -> tuple:
        return (v.get("type") != "Trailer", not v.get("official"), v.get("iso_639_1") not in (None, "en"))

    best = sorted([v for v in yt if v.get("type") in ("Trailer", "Teaser")], key=rank)
    return best[0]["key"] if best else None


def details(tid: int) -> dict:
    """Overview and trailer (cheap: no images or Gemini), for filling in movies fetched before they existed."""
    info = get(f"/movie/{tid}", append_to_response="videos")
    return {
        "overview": info.get("overview") or None,
        "trailer": pick_trailer(info.get("videos", {}).get("results", [])),
    }


def media(tid: int, title: str = "", year: int = 0, vision: bool = True) -> dict:
    """Poster, details and 5 stills. With `vision`, Gemini picks and orders the stills from up to 20 candidates
    (dropping promo art and near-duplicates); otherwise they're ordered by TMDB popularity (pick_stills)."""
    info = get(f"/movie/{tid}", append_to_response="images,credits,videos", include_image_language="en,null")
    imgs = info.get("images", {})
    backdrops = imgs.get("backdrops", [])
    if vision and backdrops:
        cands = candidates(backdrops)
        pick = gemini_pick([thumb(b["file_path"]) for b in cands], title, year)
        stills = [cands[i]["file_path"] for i in pick]
    else:
        stills = pick_stills(backdrops)
    crew = info.get("credits", {}).get("crew", [])
    return {
        "tmdb_id": tid,
        "poster": pick_poster(imgs.get("posters", [])),
        "stills": stills,
        "runtime": info.get("runtime") or None,
        "director": ", ".join(c["name"] for c in crew if c.get("job") == "Director") or None,
        "genres": [g["name"] for g in info.get("genres", [])],
        "overview": info.get("overview") or None,
        "trailer": pick_trailer(info.get("videos", {}).get("results", [])),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, help="only the first N catalogue movies")
    ap.add_argument("--force", action="store_true", help="redo movies that already have media")
    ap.add_argument("--delay", type=float, default=4.0, help="seconds between movies (Gemini free tier: 15/minute)")
    ap.add_argument("--no-vision", action="store_true", help="order stills by TMDB popularity, without Gemini")
    ap.add_argument("--only", help="just this film_id (or exact title)")
    a = ap.parse_args()
    cat = pd.read_csv(MOVIES / "catalogue.csv")
    ids = pd.read_csv(MOVIES / "rankings.csv").set_index("film_id")["imdb_id"]
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    rows = cat.head(a.limit) if a.limit else cat
    if a.only:
        rows = cat[(cat["film_id"] == a.only) | (cat["title"] == a.only)]
    for i, (fid, title, year) in enumerate(rows[["film_id", "title", "year"]].itertuples(index=False), 1):
        if fid in out and not a.force:
            if "trailer" not in out[fid]:  # fetched before trailers and overviews were added
                out[fid] |= details(out[fid]["tmdb_id"])
                OUT.write_text(json.dumps(out, indent=1) + "\n")
            continue
        tid = tmdb_id(ids.get(fid), title, int(year))
        if tid is None:
            print(f"{i}/{len(rows)} {title} ({year}): NOT FOUND", file=sys.stderr)
            continue
        out[fid] = media(tid, title, int(year), vision=not a.no_vision)
        n = len(out[fid]["stills"])
        print(f"{i}/{len(rows)} {title} ({year}): {n} stills{'' if n == STILLS else ' (SHORT)'}", file=sys.stderr)
        OUT.write_text(json.dumps(out, indent=1) + "\n")
        time.sleep(a.delay)


if __name__ == "__main__":
    main()
