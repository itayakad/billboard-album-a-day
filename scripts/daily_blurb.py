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
EPOCH = dt.date(2026, 12, 2)  # must match web/src/lib/schedule.ts
UA = "album-a-day-blurbs/1.0 (GitHub Actions)"
# Tried in order; "latest" aliases keep working as Google retires versions.
MODELS = [m for m in [os.environ.get("GEMINI_MODEL"), "gemini-flash-latest", "gemini-3.8-flash",
                      "gemini-3.5-flash", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"] if m]

PROMPT = """You are writing the daily note for a music app that recommends one album a day.

Album: "{title}" by {performer} ({year})

Background (from Wikipedia; may be empty):
\"\"\"
{context}
\"\"\"

Write ONE paragraph of 45-60 words that makes someone want to listen today.
- Be insightful: give the listener something specific to notice or understand — how it was made,
  what it was reacting to, what makes its sound or songs distinctive, or why it mattered.
- Match the emotional register of the album itself. A grief-stricken or bleak record gets a quiet,
  serious, tender voice; a party record gets energy and fun; a swaggering one gets swagger. Never be
  jokey about a sad album or stiff about a playful one.
- Only state facts supported by the background text or that you are highly confident about. If unsure, focus on
  feel and sound instead of inventing details. No made-up quotes, dates, or numbers.
- Don't mention chart positions, rankings, sales, or this app. Don't start with the album title.
- Don't end with a call to action or cliché (no "press play", "crank it up", "let it wash over you"). End on an insight or image.
- Plain text only: no markdown, no headings, no emojis, no quotation marks around the whole thing.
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
    ext = http_json(api + urllib.parse.urlencode({
        "action": "query", "prop": "extracts", "explaintext": 1, "exsectionformat": "plain",
        "exchars": 6000, "titles": page, "format": "json", "redirects": 1}))
    p = next(iter(ext["query"]["pages"].values()))
    return p.get("extract", "") or "", p.get("title", page)


def _is_album_article(text: str, title: str, performer: str) -> bool:
    lead = _norm(text[:400])
    first_artist_word = _norm(performer).split(" ")[-1] if performer else ""
    return ("album" in lead or "soundtrack" in lead or "cast recording" in lead) and \
        _norm(title).split(" ")[0] in lead and (not first_artist_word or first_artist_word in _norm(text[:800]))


def wikipedia_context(title: str, performer: str) -> tuple[str, str | None]:
    """Find the album's own Wikipedia article (not the artist's) and return (text, url)."""
    base = re.sub(r"\s*\(.*?\)\s*$", "", title).strip()
    candidates = [f"{base} ({performer} album)", f"{base} (album)", base]
    res = http_json("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(
        {"action": "query", "list": "search", "srsearch": f"{base} {performer} album", "srlimit": 6, "format": "json"}))
    candidates += [h["title"] for h in res.get("query", {}).get("search", [])
                   if _norm(base) in _norm(h["title"])]  # the page title must contain the album title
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


def gemini(prompt: str, key: str) -> tuple[str, str]:
    last = None
    for model in MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            res = http_json(url, {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.9, "maxOutputTokens": 600},
            }, headers={"x-goog-api-key": key})
            text = "".join(p.get("text", "") for p in res["candidates"][0]["content"]["parts"]).strip()
            if text:
                return text, model
        except Exception as e:  # try the next model name
            last = e
            print(f"  {model} failed: {e}", file=sys.stderr)
    raise RuntimeError(f"All Gemini models failed: {last}")


def clean(text: str) -> str:
    text = re.sub(r"[*_#`]", "", text).strip().strip('"').strip()
    return re.sub(r"\s*\n+\s*", " ", text)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", action="append", help="YYYY-MM-DD (repeatable). Default: today and tomorrow, UTC")
    ap.add_argument("--force", action="store_true", help="regenerate even if the file exists")
    ap.add_argument("--out-dir", default=str(OUT_DIR))
    ap.add_argument("--dry-run", action="store_true", help="print the prompt; no AI request, no file")
    args = ap.parse_args()

    albums = json.loads(ALBUMS.read_text())
    today = dt.datetime.now(dt.timezone.utc).date()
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
        prompt = PROMPT.format(title=a["title"], performer=a["performer"], year=a["releaseYear"], context=context[:5000])
        if args.dry_run:
            print(prompt)
            continue
        if not key:
            sys.exit("GEMINI_API_KEY is not set (add it as a repository secret)")
        text, model = gemini(prompt, key)
        out.write_text(json.dumps({
            "date": str(date), "albumId": a["id"], "title": a["title"], "performer": a["performer"],
            "blurb": clean(text), "source": wiki_url, "model": model,
            "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        }, indent=1, ensure_ascii=False))
        print(f"  wrote {out} ({len(text.split())} words, {model})")


if __name__ == "__main__":
    main()
