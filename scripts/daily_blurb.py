#!/usr/bin/env python3
"""Write the daily album blurb: one Gemini request per day, grounded in Wikipedia.

Run by .github/workflows/daily-blurb.yml. Writes web/public/blurbs/YYYY-MM-DD.json for
today and tomorrow (UTC) if missing, so every time zone has its blurb before its day starts.
Existing files are never regenerated, so a normal day costs exactly one request.
"""

import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALBUMS = ROOT / "web/public/albums.json"
OUT_DIR = ROOT / "web/public/blurbs"
SPOTIFY_DAYS_AHEAD = 3  # resolve Spotify album links for today .. today+N
EPOCH = dt.date(2026, 12, 2)  # must match web/src/lib/schedule.ts
UA = "album-a-day-blurbs/1.0 (GitHub Actions)"
# Tried in order; "latest" aliases keep working as Google retires versions.
# flash-lite first: reliable when the bigger Flash models are overloaded.
MODELS = [
    m
    for m in [
        os.environ.get("GEMINI_MODEL"),
        "gemini-3.5-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-flash-latest",
        "gemini-3.5-flash",
    ]
    if m
]
MAX_WORDS = 60

PROMPT = """You are writing the daily note for a music app that recommends one album a day.
The reader is about to listen and wants to understand what they're hearing and why it matters.

Album: "{title}" by {performer} ({year})

About the album (Wikipedia; may be empty):
\"\"\"
{context}
\"\"\"

About the artist (Wikipedia; may be empty):
\"\"\"
{artist_context}
\"\"\"

Write ONE paragraph of exactly three sentences, 40-55 words total (hard limit: 55):
1. Where this album sits in the artist's story (debut, breakthrough, comeback, reinvention...) and why
   it matters to them — compressed into one dense sentence, no scene-setting.
2. What it did to their sound: the concrete change (producer, lineup, genre, approach) and why it
   defines or departs from what they're known for.
3. Start with "Listen for" and name one specific song plus the sound or detail to notice in it.
Rules:
- Every sentence must carry a fact or a specific observation. No filler and no stacks of adjectives
  ("raw", "swaggering", "timeless", "masterpiece", "unforgettable", "iconic" and similar add nothing).
- Use names: songs, producers, band members, places, years.
- Only state facts supported by the text above or that you are highly confident about. Never invent
  quotes, dates, or numbers. If the background is thin, be briefer rather than vague.
- Let the tone fit the album (quiet and serious for a sad record, lively for a fun one), but keep it
  informative, like a knowledgeable friend, not an advert.
- Don't mention chart positions, rankings, sales, or this app. Don't start with the album title.
  Don't end with a call to action.
- Plain text only: no markdown, no emojis, no surrounding quotation marks.
"""


def http_json(url: str, data: dict | None = None, headers: dict | None = None) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
    if data is not None:
        req.data = json.dumps(data).encode()
        req.add_header("Content-Type", "application/json")
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503) or attempt == 3:
                raise
            time.sleep(10 * (attempt + 1))


def album_for(date: dt.date, albums: list) -> dict:
    return albums[(date - EPOCH).days % len(albums)]


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def _extract(page: str) -> tuple[str, str]:
    api = "https://en.wikipedia.org/w/api.php?"
    ext = http_json(
        api
        + urllib.parse.urlencode(
            {
                "action": "query",
                "prop": "extracts",
                "explaintext": 1,
                "exsectionformat": "plain",
                "exchars": 6000,
                "titles": page,
                "format": "json",
                "redirects": 1,
            }
        )
    )
    p = next(iter(ext["query"]["pages"].values()))
    return p.get("extract", "") or "", p.get("title", page)


def _is_album_article(text: str, title: str, performer: str) -> bool:
    lead = _norm(text[:400])
    first_artist_word = _norm(performer).split(" ")[-1] if performer else ""
    return (
        ("album" in lead or "soundtrack" in lead or "cast recording" in lead)
        and _norm(title).split(" ")[0] in lead
        and (not first_artist_word or first_artist_word in _norm(text[:800]))
    )


def wikipedia_context(title: str, performer: str) -> tuple[str, str | None]:
    """Find the album's own Wikipedia article (not the artist's) and return (text, url)."""
    base = re.sub(r"\s*\(.*?\)\s*$", "", title).strip()
    candidates = [f"{base} ({performer} album)", f"{base} (album)", base]
    res = http_json(
        "https://en.wikipedia.org/w/api.php?"
        + urllib.parse.urlencode(
            {
                "action": "query",
                "list": "search",
                "srsearch": f"{base} {performer} album",
                "srlimit": 6,
                "format": "json",
            }
        )
    )
    candidates += [
        h["title"] for h in res.get("query", {}).get("search", []) if _norm(base) in _norm(h["title"])
    ]  # the page title must contain the album title
    seen = set()
    for page in candidates:
        if page in seen:
            continue
        seen.add(page)
        text, resolved = _extract(page)
        if text and _is_album_article(text, base, performer):
            url = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(resolved.replace(" ", "_"))
            return re.sub(r"\n{2,}", "\n", text).strip(), url
    return "", None


def artist_context(performer: str) -> str:
    if not performer or performer.lower() in ("soundtrack", "various artists") or "cast" in performer.lower():
        return ""
    for page in (f"{performer} (band)", performer):
        try:
            text, _ = _extract(page)
        except Exception:
            continue
        lead = _norm(text[:500])
        if any(
            w in lead
            for w in ("band", "singer", "rapper", "musician", "songwriter", "group", "duo", "artist", "composer")
        ):
            return re.sub(r"\n{2,}", "\n", text[:3000]).strip()
    return ""


def gemini(prompt: str, key: str) -> tuple[str, str]:
    last = None
    for model in MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            res = http_json(
                url,
                {
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.9, "maxOutputTokens": 600},
                },
                headers={"x-goog-api-key": key},
            )
            text = "".join(p.get("text", "") for p in res["candidates"][0]["content"]["parts"]).strip()
            if text:
                return text, model
        except Exception as e:  # try the next model name
            last = e
            print(f"  {model} failed: {e}", file=sys.stderr)
    raise RuntimeError(f"All Gemini models failed: {last}")


def clean(text: str) -> str:
    text = re.sub(r"[*_#`]", "", text).strip().strip('"').strip()
    text = re.sub(r"\s*\n+\s*", " ", text)
    # Enforce the length so it fits the panel: drop whole trailing sentences past MAX_WORDS.
    # Keep the closing "Listen for..." sentence; drop middle sentences first if it's too long.
    sentences = re.split(r"(?<=[.!?])\s+", text)
    while len(sentences) > 2 and len(" ".join(sentences).split()) > MAX_WORDS:
        del sentences[-2]
    return " ".join(sentences)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", action="append", help="YYYY-MM-DD (repeatable). Default: today and tomorrow, UTC")
    ap.add_argument("--force", action="store_true", help="regenerate even if the file exists")
    ap.add_argument("--out-dir", default=str(OUT_DIR))
    ap.add_argument("--dry-run", action="store_true", help="print the prompt; no AI request, no file")
    args = ap.parse_args()

    albums = json.loads(ALBUMS.read_text())
    today = dt.datetime.now(dt.UTC).date()
    dates = [dt.date.fromisoformat(d) for d in args.date] if args.date else [today, today + dt.timedelta(days=1)]
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    key = os.environ.get("GEMINI_API_KEY", "")

    for date in dates:
        out = out_dir / f"{date}.json"
        if out.exists() and not args.force:
            print(f"{date}: already written, skipping")
            continue
        a = album_for(date, albums)
        context, wiki_url = wikipedia_context(a["title"], a["performer"])
        print(f"{date}: {a['title']} — {a['performer']} | wikipedia: {wiki_url or 'not found'}")
        prompt = PROMPT.format(
            title=a["title"],
            performer=a["performer"],
            year=a["releaseYear"],
            context=context[:5000],
            artist_context=artist_context(a["performer"]),
        )
        if args.dry_run:
            print(prompt)
            continue
        if not key:
            sys.exit("GEMINI_API_KEY is not set (add it as a repository secret)")
        text, model = gemini(prompt, key)
        out.write_text(
            json.dumps(
                {
                    "date": str(date),
                    "albumId": a["id"],
                    "title": a["title"],
                    "performer": a["performer"],
                    "blurb": clean(text),
                    "source": wiki_url,
                    "model": model,
                    "generatedAt": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
                },
                indent=1,
                ensure_ascii=False,
            )
        )
        print(f"  wrote {out} ({len(text.split())} words, {model})")

    if not args.date and not args.dry_run:
        spotify_links(albums, today)
        top_songs(albums, today)
        album_colors(albums, today)


def spotify_links(albums: list, today: dt.date):
    """Direct Spotify album links for the next few days' albums. Never fails the run."""
    if not (os.environ.get("SPOTIFY_CLIENT_ID") and os.environ.get("SPOTIFY_CLIENT_SECRET")):
        print("Spotify credentials not set, skipping album links")
        return
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import spotify_ids

    idx = [(today + dt.timedelta(days=d) - EPOCH).days % len(albums) for d in range(SPOTIFY_DAYS_AHEAD + 1)]
    try:
        if spotify_ids.resolve(albums, idx):
            spotify_ids.save(albums)
    except Exception as e:
        print(f"Spotify lookup failed: {e}", file=sys.stderr)


def top_songs(albums: list, today: dt.date):
    """Most popular track (Deezer) for the next few days' albums. Never fails the run."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import top_songs as ts

    idx = [(today + dt.timedelta(days=d) - EPOCH).days % len(albums) for d in range(SPOTIFY_DAYS_AHEAD + 1)]
    try:
        ts.resolve(albums, idx)
    except Exception as e:
        print(f"Top song lookup failed: {e}", file=sys.stderr)


def album_colors(albums: list, today: dt.date):
    """Background colors from the next few days' covers. Never fails the run."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import album_colors as ac

    idx = [(today + dt.timedelta(days=d) - EPOCH).days % len(albums) for d in range(SPOTIFY_DAYS_AHEAD + 1)]
    try:
        ac.resolve(albums, idx)
    except Exception as e:
        print(f"Album colors failed: {e}", file=sys.stderr)


if __name__ == "__main__":
    main()
