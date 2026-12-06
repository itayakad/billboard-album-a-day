#!/usr/bin/env python3
"""Write album blurbs: one Gemini request per album, grounded in Wikipedia.

Saves blurb, blurbSource and blurbModel in collection.json for every album that doesn't have a blurb
yet, so any album can be opened with its write-up, whether or not it has been an album of the day.
Existing blurbs are never regenerated unless --force is given.

    python3 scripts/blurbs.py                 # every missing blurb
    python3 scripts/blurbs.py --limit 20      # the next 20 missing, in schedule order
    python3 scripts/blurbs.py --id c4dbf95ad3 --force
    python3 scripts/blurbs.py --id c4dbf95ad3 --force --no-save   # try a prompt change: print only
    python3 scripts/blurbs.py --date 2026-12-04 --dry-run   # the prompt for that day's album
"""

import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import album_data  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
_env = ROOT / ".env"
if _env.exists():
    for _line in _env.read_text().splitlines():
        _k, _sep, _v = _line.partition("=")
        if _sep and not _line.lstrip().startswith("#"):
            os.environ.setdefault(_k.strip(), _v.strip().strip("\"'"))
EPOCH = dt.date(2026, 12, 2)  # must match web/src/lib/schedule.ts
UA = "album-a-day-blurbs/1.0"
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


WIKI_CACHE = ROOT / ".wiki_cache.json"  # gitignored: Wikipedia answers by URL, so re-runs don't re-ask
WIKI_GAP = 1.0  # seconds between Wikipedia requests; it rate-limits bursts with 429s
_wiki: dict | None = None
_wiki_dirty = False
_wiki_last = 0.0


def _wiki_cache() -> dict:
    global _wiki
    if _wiki is None:
        _wiki = json.loads(WIKI_CACHE.read_text()) if WIKI_CACHE.exists() else {}
    return _wiki


def save_wiki_cache():
    global _wiki_dirty
    if _wiki_dirty and _wiki is not None:
        WIKI_CACHE.write_text(json.dumps(_wiki))
        _wiki_dirty = False


def retry_wait(e: urllib.error.HTTPError, attempt: int) -> float:
    """Seconds to wait before retrying: the server's Retry-After if it gave one (capped), else a back-off."""
    try:
        return min(float(e.headers.get("Retry-After")), 120.0)
    except (TypeError, ValueError, AttributeError):
        return 10.0 * (attempt + 1)


def http_json(url: str, data: dict | None = None, headers: dict | None = None) -> dict:
    global _wiki_dirty, _wiki_last
    wiki = data is None and url.startswith("https://en.wikipedia.org/")
    if wiki and url in _wiki_cache():
        return _wiki_cache()[url]
    req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
    if data is not None:
        req.data = json.dumps(data).encode()
        req.add_header("Content-Type", "application/json")
    for attempt in range(6):
        if wiki:
            time.sleep(max(0.0, _wiki_last + WIKI_GAP - time.time()))
            _wiki_last = time.time()
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                result = json.load(r)
            if wiki:
                _wiki_cache()[url] = result
                _wiki_dirty = True
            return result
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503) or attempt == 5:
                raise
            time.sleep(retry_wait(e, attempt))


def album_for(date: dt.date, albums: list) -> dict:
    """The day's album, as the app picks it: albums flagged `excluded` are skipped (web/src/lib/schedule.ts)."""
    daily = [a for a in albums if not a.get("excluded")] or albums
    return daily[(date - EPOCH).days % len(daily)]


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()  # "Björk" -> "Bjork"
    return re.sub(r"[^a-z0-9]+", " ", s.lower().replace("&", " and ")).strip()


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
    pages = (ext.get("query") or {}).get("pages") or {}
    if not pages:
        return "", page  # an invalid title (Wikipedia returns an error instead of a page)
    p = next(iter(pages.values()))
    return p.get("extract", "") or "", p.get("title", page)


def _is_other_article(resolved: str, text: str, title: str) -> bool:
    """A tour, discography or film page that mentions the album but isn't about it."""
    name, lead = _norm(resolved), text[:300]
    if "discography" in name or re.search(r"\b(is|was) (a|an|the) (\w+ ){0,4}(concert )?tour\b", lead, re.I):
        return True
    return "tour" in name.split() and "tour" not in _norm(title).split()


def _compact(s: str) -> str:
    return _norm(s).replace(" ", "")


def _is_artist_article(text: str) -> bool:
    """The band's or singer's own page: its first sentence calls the subject a band, singer etc. before
    it mentions any album ("The Eagles are an American rock band...")."""
    first = re.split(r"(?<=[a-z]{2}\.)\s", text[:400], maxsplit=1)[0].lower()
    who = re.search(r"\b(band|group|duo|singer|rapper|musician|songwriter)\b", first)
    what = re.search(r"\b(album|soundtrack|mixtape|recording|compilation)\b", first)
    return bool(who) and (not what or who.start() < what.start())


def _page_is_named(resolved: str, title: str) -> bool:
    """The page title is the album's name, with any "(... album)" qualifier dropped."""
    name = re.sub(r"\s*\(.*\)\s*$", "", resolved).strip()
    return name.lower() == title.lower() or (_compact(name) != "" and _compact(name) == _compact(title))


def _is_album_article(text: str, title: str, performer: str, resolved: str = "") -> bool:
    """The album's own article: its first sentence starts with the album's name, calls it an album (or
    soundtrack, mixtape, cast recording) and names the artist."""
    if re.search(r"\b(is|was) (a|the) (\w+ )?(song|single)\b", text[:300], re.I):
        return False  # the title track's article, not the album's
    lead = _norm(text[:400])
    name = _compact(title)
    last_artist_word = _compact(_norm(performer).split(" ")[-1]) if performer else ""
    return (
        not _is_artist_article(text)
        and (_page_is_named(resolved, title) or (bool(name) and name in _compact(text[: len(title) + 25])))
        and any(w in lead for w in ("album", "soundtrack", "cast recording", "mixtape"))
        and (not last_artist_word or last_artist_word in _compact(text[:800]))
    )


def wikipedia_context(title: str, performer: str, year: str | None = None) -> tuple[str, str | None]:
    """Find the album's own Wikipedia article (not the artist's or a disambiguation page) and return
    (text, url). With a year, an article whose lead mentions it wins over earlier candidates."""
    base = re.sub(r"\s*[(\[].*?[)\]]\s*$", "", title).strip() or title.strip("[]() ")
    candidates = [f"{base} ({performer} album)", f"{base} (album)", base]
    if year:
        candidates.insert(1, f"{base} ({year} album)")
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
    hits = [h["title"] for h in res.get("query", {}).get("search", [])]
    compact = _norm(base).replace(" ", "")
    # hits whose title contains the album title first ("Doggystyle" for "Doggy Style"), then the rest;
    # _is_album_article still has to accept each one
    candidates += sorted(hits, key=lambda h: compact not in _norm(h).replace(" ", ""))
    seen, first = set(), None
    for page in candidates:
        if page in seen:
            continue
        seen.add(page)
        text, resolved = _extract(page)
        disambiguation = "(disambiguation)" in resolved or re.search(r"may (also )?refer to", text[:400])
        if not text or disambiguation or _is_other_article(resolved, text, base):
            continue
        if not _is_album_article(text, base, performer, resolved):
            continue
        url = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(resolved.replace(" ", "_"))
        hit = (re.sub(r"\n{2,}", "\n", text).strip(), url)
        if not year or str(year) in text[:1500]:
            return hit
        first = first or hit
    return first or ("", None)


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
                    "generationConfig": {"temperature": 0.9, "maxOutputTokens": 8192},
                },
                headers={"x-goog-api-key": key},
            )
            cand = res["candidates"][0]
            text = "".join(p.get("text", "") for p in cand["content"]["parts"] if not p.get("thought")).strip()
            if cand.get("finishReason", "STOP") != "STOP":
                raise RuntimeError(f"finishReason {cand.get('finishReason')}")
            if not usable(clean(text)):
                raise RuntimeError(f"unusable output: {text[:60]!r}")
            return text, model
        except Exception as e:  # try the next model name
            last = e
            print(f"  {model} failed: {e}", file=sys.stderr)
    raise RuntimeError(f"All Gemini models failed: {last}")


def usable(blurb: str) -> bool:
    """A finished blurb: enough words, ends a sentence, and no drafting notes leaked from the model."""
    n = len(blurb.split())
    if n < 25 or n > MAX_WORDS or not re.search(r"[.!?][\"')\u201d]?$", blurb):
        return False
    return not re.search(r"\b(draft \d|word count|target:|tightening|revised version)\b", blurb, re.I)


def clean(text: str) -> str:
    text = re.sub(r"[*_#`]", "", text).strip().strip('"').strip()
    text = re.sub(r"\s*\n+\s*", " ", text)
    # Enforce the length so it fits the panel: drop whole trailing sentences past MAX_WORDS.
    # Keep the closing "Listen for..." sentence; drop middle sentences first if it's too long.
    sentences = re.split(r"(?<=[.!?])\s+", text)
    while len(sentences) > 2 and len(" ".join(sentences).split()) > MAX_WORDS:
        del sentences[-2]
    return " ".join(sentences)


WIKI_OVERRIDES = Path(__file__).with_name("wiki_overrides.json")


def wiki_overrides() -> dict:
    """{album id: Wikipedia page} for albums the search can't find or gets wrong."""
    return json.loads(WIKI_OVERRIDES.read_text()) if WIKI_OVERRIDES.exists() else {}


def album_context(a: dict) -> tuple[str, str | None]:
    page = wiki_overrides().get(a.get("id"))
    if page:
        text, resolved = _extract(page)
        url = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(resolved.replace(" ", "_"))
        return re.sub(r"\n{2,}", "\n", text).strip(), url
    return wikipedia_context(a["title"], a["performer"], a.get("releaseYear"))


def write_blurb(a: dict, key: str, dry_run: bool = False, save: bool = True, path=None) -> bool:
    """Generate one album's blurb and save it to the collection (blurb, blurbSource, blurbModel).
    Returns False on a dry run. With save=False it only prints the blurb (for testing prompt changes)."""
    context, wiki_url = album_context(a)
    print(f"{a['id']}: {a['title']} — {a['performer']} | wikipedia: {wiki_url or 'not found'}")
    prompt = PROMPT.format(
        title=a["title"],
        performer=a["performer"],
        year=a["releaseYear"],
        context=context[:5000],
        artist_context=artist_context(a["performer"]),
    )
    if dry_run:
        print(prompt)
        return False
    text, model = gemini(prompt, key)
    blurb = clean(text)
    if save:
        album_data.set_fields({a["id"]: {"blurb": blurb, "blurbSource": wiki_url, "blurbModel": model}}, path)
        a["blurb"] = blurb
    print(f"  {'wrote' if save else 'generated (not saved)'} ({len(blurb.split())} words, {model}): {blurb}")
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", action="append", help="album id (repeatable). Default: every album")
    ap.add_argument("--date", action="append", help="YYYY-MM-DD: that day's album (repeatable)")
    ap.add_argument("--limit", type=int, help="write at most N blurbs")
    ap.add_argument("--force", action="store_true", help="regenerate even if the album has a blurb")
    ap.add_argument("--no-save", action="store_true", help="print the new blurbs without saving them")
    ap.add_argument("--dry-run", action="store_true", help="print the prompt; no AI request, nothing saved")
    args = ap.parse_args()

    albums = album_data.load()
    if args.id or args.date:
        by_id = {a["id"]: a for a in albums}
        chosen = [by_id[i] for i in args.id or []]
        chosen += [album_for(dt.date.fromisoformat(d), albums) for d in args.date or []]
    else:
        # Schedule order from today, so a partial run covers the next days first.
        start = (dt.datetime.now(dt.UTC).date() - EPOCH).days % len(albums)
        chosen = albums[start:] + albums[:start]
    key = os.environ.get("GEMINI_API_KEY", "")
    if not key and not args.dry_run:
        sys.exit("GEMINI_API_KEY is not set (put it in .env)")

    written = failed = 0
    for a in chosen:
        if args.limit is not None and written >= args.limit:
            break
        if a.get("blurb") and not args.force:
            continue
        try:
            written += write_blurb(a, key, args.dry_run, save=not args.no_save)
        except Exception as e:  # keep going; a re-run picks up what's missing
            failed += 1
            print(f"  FAILED {a['id']} {a['title']}: {e}", file=sys.stderr)
        save_wiki_cache()
    missing = sum(not a.get("blurb") for a in album_data.load())
    print(f"wrote {written}, failed {failed}; {missing} of {len(albums)} albums still have no blurb")


if __name__ == "__main__":
    main()
