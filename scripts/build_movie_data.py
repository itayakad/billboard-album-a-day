#!/usr/bin/env python3
"""Build the app's movie data: web/public/movies.json, the catalogue movies that have TMDB media, and
movie_titles.json, every catalogue title (for the scene game's guess search).

Joins movies/catalogue.csv (rank_movies.py), movies/rankings.csv (box office and scores) and movies/media.json
(scripts/tmdb_media.py: poster, stills, runtime, director, genres) and movies/chart_runs.json
(scripts/boxoffice_weekly.py: weekly box office runs). Movies without media yet are left out, so the
file grows as tmdb_media.py runs. Order = catalogue rank.

    python3 scripts/build_movie_data.py
"""

import json
import math
import random
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
MOVIES = ROOT / "movies"
OUT = ROOT / "web" / "public" / "movies.json"
TITLES = ROOT / "web" / "public" / "movie_titles.json"
IMG = "https://image.tmdb.org/t/p/"


def _num(v):
    """A plain number for JSON, or None for NaN/missing."""
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    return int(v) if float(v).is_integer() else round(float(v), 1)


SCENES = 5  # stills the game needs (web/src/lib/movies.ts SCENES)


def load_awards(folder: Path) -> dict:
    """awards.json (from Wikidata) with awards_overrides.json's hand corrections on top ({film_id: {wins, oscars}})."""
    out = {}
    for name in ("awards.json", "awards_overrides.json"):
        f = folder / name
        out |= json.loads(f.read_text()) if f.exists() else {}
    return out


def load_media(folder: Path) -> dict:
    """media.json (tmdb_media.py) with media_overrides.json's hand corrections merged in per field
    ({film_id: {"runtime": 229, "trailer": "<youtube key>", "note": "..."}}), so a re-fetch can't undo them."""
    f = folder / "media.json"
    media = json.loads(f.read_text()) if f.exists() else {}
    o = folder / "media_overrides.json"
    for fid, fix in (json.loads(o.read_text()) if o.exists() else {}).items():
        if fid in media:
            media[fid] = media[fid] | {k: v for k, v in fix.items() if k != "note"}
    return media


def build(
    catalogue: pd.DataFrame,
    rankings: pd.DataFrame,
    media: dict,
    blurbs: dict | None = None,
    awards: dict | None = None,
    colors: dict | None = None,
    charts: dict | None = None,
) -> list[dict]:
    """One app record per catalogue movie with media, in catalogue order. `rank` is the place in the catalogue."""
    scores = rankings.set_index("film_id")
    out = []
    for rank, (fid, title, year) in enumerate(catalogue[["film_id", "title", "year"]].itertuples(index=False), 1):
        m = media.get(fid)
        if not m or not m.get("stills"):
            continue
        s = scores.loc[fid] if fid in scores.index else pd.Series(dtype=object)
        out.append(
            {
                "id": fid,
                "rank": rank,
                "title": title,
                "year": int(year),
                "poster": IMG + "w500" + m["poster"] if m.get("poster") else None,
                "stills": [IMG + "w780" + p for p in m["stills"]],
                "runtime": m.get("runtime"),
                "director": m.get("director"),
                "genre": (m.get("genres") or [None])[0],
                # box office in today's dollars (inflation-adjusted)
                "boxOffice": round(s["boxoffice_adj"]) if pd.notna(s.get("boxoffice_adj")) else None,
                "critic": _num(s.get("critic")),
                "audience": _num(s.get("audience")),
                "trailer": "https://www.youtube.com/watch?v=" + m["trailer"] if m.get("trailer") else None,
            }
        )
        aw = (awards or {}).get(fid)
        out[-1] |= {"awards": aw["wins"], "oscars": aw["oscars"]} if aw else {"awards": None, "oscars": None}
        if (colors or {}).get(fid):  # poster colors for the page background (movie_colors.py)
            out[-1]["colors"] = colors[fid]
        if (charts or {}).get(fid):  # weekly box office run for the chart panel (boxoffice_weekly.py)
            out[-1]["chart"] = charts[fid]
        if len(m["stills"]) < SCENES:  # too few for the game: in the catalogue, never movie of the day
            out[-1]["excluded"] = True
        b = (blurbs or {}).get(fid)
        if b and b.get("blurb"):
            out[-1] |= {"blurb": b["blurb"], "blurbSource": b.get("source")}
    return out


def titles(catalogue: pd.DataFrame) -> list[dict]:
    """Every catalogue movie's id, title and year: the guess search of the scene game."""
    return [{"id": f, "title": t, "year": int(y)} for f, t, y in catalogue[["film_id", "title", "year"]].values]


SEED = 20261209  # fixed shuffle seed for the weekend order


def main() -> None:
    media = load_media(MOVIES)
    cat = pd.read_csv(MOVIES / "catalogue.csv")
    blurbs_path = MOVIES / "blurbs.json"
    blurbs = json.loads(blurbs_path.read_text()) if blurbs_path.exists() else {}
    awards = load_awards(MOVIES)
    colors_path = MOVIES / "colors.json"
    colors = json.loads(colors_path.read_text()) if colors_path.exists() else {}
    charts_path = MOVIES / "chart_runs.json"
    charts = json.loads(charts_path.read_text()) if charts_path.exists() else {}
    movies = build(cat, pd.read_csv(MOVIES / "rankings.csv"), media, blurbs, awards, colors, charts)
    # weekend order: a fixed shuffle (like the albums) so the schedule never hints at the ranking
    random.Random(SEED).shuffle(movies)
    OUT.write_text(json.dumps(movies, ensure_ascii=False, indent=1) + "\n")
    TITLES.write_text(json.dumps(titles(cat), ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(movies)} movies -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
