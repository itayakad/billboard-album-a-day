#!/usr/bin/env python3
"""Fill what iTunes couldn't give: cover, genre and track count, from Deezer, then Wikipedia.

build_app_data.py takes artwork, genre and (via extra_stats.py) track counts from the iTunes Search API;
albums it couldn't match have none. For those, this looks the album up on Deezer (public API, no key)
and, for anything still missing, reads the album's Wikipedia article (infobox cover and genre, track
listing). Results are saved to collection.json (artwork, genre, stats.tracks). Run album_colors.py
(colors for the new covers) afterwards.

    python3 scripts/missing_art.py
"""

import re
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import album_data  # noqa: E402
import blurbs  # noqa: E402  (Wikipedia helpers)
import top_songs  # noqa: E402  (Deezer search helpers)

API = "https://en.wikipedia.org/w/api.php?"


def deezer_info(title: str, performer: str) -> dict:
    """{artwork, genre, tracks} for the album on Deezer (only what it has); {} if there's no match."""
    al = top_songs.find_album(title, performer)
    if not al:
        return {}
    detail = top_songs.get(f"https://api.deezer.com/album/{al['id']}")
    genres = (detail.get("genres") or {}).get("data") or []
    return {
        "artwork": al.get("cover_xl") or al.get("cover_big"),
        "genre": genres[0]["name"] if genres else None,
        "tracks": detail.get("nb_tracks"),
    }


def _file_url(name: str) -> str | None:
    info = blurbs.http_json(
        API
        + urllib.parse.urlencode(
            {"action": "query", "titles": f"File:{name}", "prop": "imageinfo", "iiprop": "url", "format": "json"}
        )
    )
    p = next(iter(info.get("query", {}).get("pages", {}).values()), {})
    src = (p.get("imageinfo") or [{}])[0].get("url")
    return src.split("?")[0] if src and src.startswith("https://") else None


def infobox_genre(wikitext: str) -> str | None:
    """First genre in the infobox: "| genre = {{hlist|[[Country music|Country]]|...}}" -> "Country"."""
    m = re.search(r"\|\s*genre\s*=(.*?)(?=\n\s*\||\n\}\}|$)", wikitext, re.S)  # may be a list on the next lines
    if not m:
        return None
    link = re.search(r"\[\[(?:[^\]|]*\|)?([^\]|]+)\]\]", m.group(1))
    plain = link.group(1) if link else re.sub(r"\{\{[^|}]*\||[{}<].*", "", m.group(1))
    plain = plain.strip(" ,*")
    return plain[:1].upper() + plain[1:] if plain else None


def track_count(wikitext: str) -> int | None:
    """Tracks in the article's {{Track listing}} templates (title1, title2, ... in each)."""
    n = len(re.findall(r"\|\s*title\d+\s*=\s*\S", wikitext))
    return n or None


def wikipedia_info(title: str, performer: str, year: str | None = None, album_id: str | None = None) -> dict:
    """{artwork, genre, tracks} from the album's Wikipedia article (only what it has).

    Album covers are non-free files, which the pageimages API leaves out, so read the infobox's
    `cover =` field and look the file up. A page pinned in wiki_overrides.json (by `album_id`) wins."""
    pinned = blurbs.wiki_overrides().get(album_id) if album_id else None
    url = "https://en.wikipedia.org/wiki/" + pinned.replace(" ", "_") if pinned else None
    if not url:
        _, url = blurbs.wikipedia_context(title, performer, year)
    if not url:
        return {}
    page = urllib.parse.unquote(url.rsplit("/wiki/", 1)[1]).replace("_", " ")
    parsed = blurbs.http_json(
        API
        + urllib.parse.urlencode(
            {"action": "parse", "page": page, "prop": "wikitext", "redirects": 1, "format": "json"}
        )
    )
    wikitext = parsed.get("parse", {}).get("wikitext", {}).get("*", "")
    cover = re.search(r"\|\s*cover\s*=\s*(?:\[\[)?(?:File:|Image:)?([^\n|\]]+\.(?:jpe?g|png|gif))", wikitext, re.I)
    return {
        "artwork": _file_url(cover.group(1).strip()) if cover else None,
        "genre": infobox_genre(wikitext),
        "tracks": track_count(wikitext),
    }


def save_found(album_id: str, found: dict, path=None):
    """Store artwork/genre on the album and a track count in its stats."""

    def change(by_id):
        a = by_id.get(album_id)
        if a is None:
            return
        a.update({k: v for k, v in found.items() if k in ("artwork", "genre")})
        if found.get("tracks"):
            a["stats"] = {**(a.get("stats") or {}), "tracks": found["tracks"]}

    album_data.update(change, path)


def fill(albums: list, path=None) -> int:
    """For albums missing a cover, genre or track count, look them up and save what's found to the
    collection (and on the album dict). Returns how many albums got something."""
    filled = 0
    for a in albums:
        need = {
            "artwork": not a.get("artwork"),
            "genre": not a.get("genre"),
            "tracks": not (a.get("stats") or {}).get("tracks"),
        }
        if not any(need.values()):
            continue
        found = {k: v for k, v in deezer_info(a["title"], a["performer"]).items() if v and need[k]}
        if any(need[k] and k not in found for k in need):
            wiki = wikipedia_info(a["title"], a["performer"], a.get("releaseYear"), a.get("id"))
            found |= {k: v for k, v in wiki.items() if v and need[k] and k not in found}
        missing = [k for k in need if need[k] and k not in found]
        print(f"  {a['title']} — {a['performer']}: {found or 'nothing'}{f' (still no {missing})' if missing else ''}")
        if found:
            save_found(a["id"], found, path)
            a.update({k: v for k, v in found.items() if k != "tracks"})
            filled += 1
    return filled


def main():
    n = fill(album_data.load())
    blurbs.save_wiki_cache()
    print(f"filled {n} albums; now run album_colors.py (colors for the new covers)")


if __name__ == "__main__":
    main()
