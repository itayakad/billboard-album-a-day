"""Resolve real Spotify album URLs, stored as each album's `spotifyUrl` in collection.json.

Fills albums that don't have one yet. Running this file backfills all of
them, saving every 25 albums; if Spotify rate-limits for a long time it saves and stops, so just
run it again later.
Needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET (client-credentials flow).

    SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... python3 scripts/spotify_ids.py
"""

import base64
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
sys.path.insert(0, str(Path(__file__).resolve().parent))
import album_data  # noqa: E402

_env = ROOT / ".env"
if _env.exists():
    for line in _env.read_text().splitlines():
        k, sep, v = line.partition("=")
        if sep and not line.lstrip().startswith("#"):
            os.environ.setdefault(k.strip(), v.strip().strip("\"'"))


def token() -> str:
    cid, secret = os.environ["SPOTIFY_CLIENT_ID"], os.environ["SPOTIFY_CLIENT_SECRET"]
    req = urllib.request.Request(
        "https://accounts.spotify.com/api/token",
        data=b"grant_type=client_credentials",
        headers={"Authorization": "Basic " + base64.b64encode(f"{cid}:{secret}".encode()).decode()},
    )
    return json.load(urllib.request.urlopen(req))["access_token"]


def norm(s: str) -> str:
    s = re.sub(r"\(.*?\)|\[.*?\]", "", s.lower())
    return re.sub(r"[^a-z0-9]", "", s.replace("&", "and"))


MAX_WAIT = 120  # seconds; a longer Retry-After means a long ban, so stop instead of hanging


class RateLimited(Exception):
    pass


def search(tok: str, q: str) -> list:
    url = "https://api.spotify.com/v1/search?" + urllib.parse.urlencode({"q": q, "type": "album", "limit": 10})
    while True:
        try:
            req = urllib.request.Request(url, headers={"Authorization": f"Bearer {tok}"})
            return json.load(urllib.request.urlopen(req))["albums"]["items"]
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait = int(e.headers.get("Retry-After", "2"))
                if wait > MAX_WAIT:
                    raise RateLimited(f"Spotify asks to wait {wait}s") from e
                time.sleep(wait + 1)
                continue
            raise


def pick(items: list, title: str, artist: str):
    t, a = norm(title), norm(artist)
    best, best_score = None, -1
    for it in items:
        arts = [norm(x["name"]) for x in it["artists"]]
        artist_ok = any(x and (x in a or a in x) for x in arts)
        if not artist_ok:
            continue
        name = norm(it["name"])
        score = 3 if name == t else 2 if name.startswith(t) or t.startswith(name) else 1 if t in name else 0
        if score == 0:
            continue
        # prefer plain album over compilations / deluxe noise
        if it.get("album_type") == "album":
            score += 0.5
        if score > best_score:
            best, best_score = it, score
    return best


def resolve(albums: list, indices) -> int:
    """Add spotifyUrl to albums[i] for each index lacking one. Returns how many were added."""
    todo = [i for i in indices if not albums[i].get("spotifyUrl")]
    if not todo:
        return 0
    tok, added = token(), 0
    for i in todo:
        al = albums[i]
        title, artist = al["title"], al["performer"]
        main_artist = re.split(r"\s+(?:&|featuring|feat\.?|x|with|and)\s+|,", artist, flags=re.I)[0]
        hit = pick(search(tok, f"album:{title} artist:{main_artist}"), title, main_artist) or pick(
            search(tok, f"{title} {main_artist}"), title, main_artist
        )
        if hit:
            al["spotifyUrl"] = hit["external_urls"]["spotify"]
            added += 1
            print(f"  spotify: {title} -> {al['spotifyUrl']}")
        else:
            print(f"  spotify: no match for {title} - {artist} (keeps search link)")
    return added


def save(albums: list, path=None):
    """Save every album's spotifyUrl found so far to the collection."""
    album_data.set_fields({a["id"]: {"spotifyUrl": a["spotifyUrl"]} for a in albums if a.get("spotifyUrl")}, path)


def backfill(albums: list, chunk: int = 25, path=None) -> int:
    """Resolve every album missing a link, saving after each chunk (and before stopping on a long rate
    limit, so nothing found is lost). Returns how many were added."""
    skip = album_data.not_on_spotify()  # known not to be on Spotify: keep the search link
    todo = [i for i, a in enumerate(albums) if not a.get("spotifyUrl") and a["id"] not in skip]
    before = sum(bool(a.get("spotifyUrl")) for a in albums)
    try:
        for s in range(0, len(todo), chunk):
            if resolve(albums, todo[s : s + chunk]):
                save(albums, path)
    except RateLimited as e:
        save(albums, path)
        print(f"{e}: stopping; run again later to continue")
    return sum(bool(a.get("spotifyUrl")) for a in albums) - before


if __name__ == "__main__":
    albums = album_data.load()
    print(f"added {backfill(albums)} Spotify links; {sum(not a.get('spotifyUrl') for a in albums)} still missing")
