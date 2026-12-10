#!/usr/bin/env python3
"""Movie blurbs: the short "About" note on a movie's page, written by Gemini like the album blurbs (blurbs.py).

Context: the film's Wikipedia article (found as "Title (YEAR film)", "Title (film)" or "Title") and TMDB's
overview (from movies/media.json). Saves to movies/blurbs.json ({film_id: {blurb, source, model}});
build_movie_data.py puts them in movies.json. Same length limit as albums (about 55 words, so it fits the panel
on an iPhone SE). No spoilers.

    python3 scripts/movie_blurbs.py --only "The Dark Knight" [--force] [--no-save] [--dry-run]
"""

import argparse
import json
import os
import sys
import time
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blurbs import _extract, clean, gemini  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MOVIES = ROOT / "movies"
OUT = MOVIES / "blurbs.json"

PROMPT = """You are writing the weekend note for an app that recommends one movie each Saturday and Sunday.
The reader is about to watch it and wants to know why it matters, without spoilers.

Movie: {title} ({year}), directed by {director}

About the movie (Wikipedia; may be empty):
\"\"\"
{context}
\"\"\"

Synopsis (TMDB; may be empty): {overview}

Write ONE paragraph of exactly three sentences, 40-55 words total (hard limit: 55):
1. Where this movie sits in its director's or its stars' story, or in its genre, and why it matters, compressed
   into one dense sentence, no scene-setting.
2. What it does that stands out: a concrete choice (a performance, the way it was shot, the score, the structure)
   and why it defines or departs from what came before.
3. Start with "Watch for" and name one specific scene, performance or detail to notice, without revealing the plot.
Rules:
- No spoilers: nothing about twists, deaths or the ending.
- Every sentence must carry a fact or a specific observation. No filler and no stacks of adjectives
  ("gripping", "masterpiece", "unforgettable", "iconic", "timeless" and similar add nothing).
- Use names: actors, characters, the director, the composer, places, years.
- Only state facts supported by the text above or that you are highly confident about. Never invent quotes,
  dates, or numbers. If the background is thin, be briefer rather than vague.
- Don't mention box office, rankings, awards counts, or this app. Don't start with the movie's title.
  Don't end with a call to action.
- Plain text only: no markdown, no emojis, no surrounding quotation marks.
"""


# Films whose Wikipedia page the title search misses or gets wrong (title -> page).
WIKI_PAGES = {
    "Aladdin": "Aladdin (1992 Disney film)",
    "The Fighter": "The Fighter",
    "Frost/Nixon": "Frost/Nixon (film)",
    "Milk": "Milk (2008 American film)",
    "Demon Slayer: Kimetsu No Yaiba Infinity Castle": "Demon Slayer: Kimetsu no Yaiba – The Movie: Infinity Castle",
    "Attack on Titan: The Last Attack": "Attack on Titan: The Last Attack",
}


def wiki_candidates(title: str, year: int) -> list[str]:
    if title in WIKI_PAGES:
        return [WIKI_PAGES[title]]
    return [f"{title} ({year} film)", f"{title} (film)", title]


def film_context(title: str, year: int) -> tuple[str, str | None]:
    """The film's Wikipedia text and URL: the first candidate page whose lead calls it a film."""
    for page in wiki_candidates(title, year):
        try:
            text, resolved = _extract(page)
        except Exception:
            continue
        lead = text[:600].lower()
        if text and "film" in lead and "may refer to" not in lead:  # not a disambiguation page
            return text.strip(), "https://en.wikipedia.org/wiki/" + resolved.replace(" ", "_")
    return "", None


def write_blurb(fid: str, title: str, year: int, media: dict, key: str, dry_run=False) -> dict | None:
    context, url = film_context(title, year)
    prompt = PROMPT.format(
        title=title,
        year=year,
        director=media.get("director") or "unknown",
        context=context[:5000],
        overview=media.get("overview") or "",
    )
    print(f"{fid}: {title} ({year}) | wikipedia: {url or 'not found'}")
    if dry_run:
        print(prompt)
        return None
    text, model = gemini(prompt, key)
    blurb = clean(text)
    print(f"  ({len(blurb.split())} words, {model}): {blurb}")
    return {"blurb": blurb, "source": url, "model": model}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="just this film_id or exact title")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--force", action="store_true", help="regenerate movies that have a blurb")
    ap.add_argument("--no-save", action="store_true", help="print the blurbs without saving them")
    ap.add_argument("--dry-run", action="store_true", help="print the prompt; no AI request")
    ap.add_argument("--delay", type=float, default=6.0, help="seconds between Gemini requests (free tier)")
    a = ap.parse_args()
    key = os.environ.get("GEMINI_API_KEY", "")
    if not key and not a.dry_run:
        sys.exit("GEMINI_API_KEY is not set (put it in .env)")
    cat = pd.read_csv(MOVIES / "catalogue.csv")
    if a.only:
        cat = cat[(cat["film_id"] == a.only) | (cat["title"] == a.only)]
    media = json.loads((MOVIES / "media.json").read_text())
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    written = fails = 0
    for fid, title, year in cat[["film_id", "title", "year"]].itertuples(index=False):
        if a.limit is not None and written >= a.limit:
            break
        if (fid in out and not a.force) or fid not in media:
            continue
        try:
            b = write_blurb(fid, title, int(year), media[fid], key, a.dry_run)
        except Exception as e:  # keep going; a re-run picks up what's missing
            print(f"  failed: {e}", file=sys.stderr)
            fails += 1
            if fails >= 3:  # Gemini's daily limit is probably used up: stop instead of retrying into it
                sys.exit("3 failures in a row; stopping. Re-run later to fill in the rest.")
            continue
        fails = 0
        if b and not a.no_save:
            out[fid] = b
            OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
        written += 1
        if not a.dry_run:
            time.sleep(a.delay)


if __name__ == "__main__":
    main()
