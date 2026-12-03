"""Resolve real Spotify album URLs for web/public/albums.json.

Adds `spotifyUrl` to each album (skips ones that already have it).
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

ALBUMS = Path(__file__).resolve().parent.parent / "web" / "public" / "albums.json"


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


def search(tok: str, q: str) -> list:
    url = "https://api.spotify.com/v1/search?" + urllib.parse.urlencode({"q": q, "type": "album", "limit": 10})
    while True:
        try:
            req = urllib.request.Request(url, headers={"Authorization": f"Bearer {tok}"})
            return json.load(urllib.request.urlopen(req))["albums"]["items"]
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(int(e.headers.get("Retry-After", "2")) + 1)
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


def main():
    albums = json.loads(ALBUMS.read_text())
    tok = token()
    missed = []
    for i, al in enumerate(albums):
        if al.get("spotifyUrl"):
            continue
        title, artist = al["title"], al["performer"]
        main_artist = re.split(r"\s+(?:&|featuring|feat\.?|x|with|and)\s+|,", artist, flags=re.I)[0]
        hit = pick(search(tok, f"album:{title} artist:{main_artist}"), title, main_artist) \
            or pick(search(tok, f"{title} {main_artist}"), title, main_artist)
        if hit:
            al["spotifyUrl"] = hit["external_urls"]["spotify"]
        else:
            missed.append(f"{title} — {artist}")
        if i % 50 == 0:
            print(f"{i}/{len(albums)}", file=sys.stderr)
            ALBUMS.write_text(json.dumps(albums, indent=1, ensure_ascii=False))
        time.sleep(0.05)
    ALBUMS.write_text(json.dumps(albums, indent=1, ensure_ascii=False))
    print(f"done; {len(missed)} unmatched (will use search link):")
    for m in missed:
        print("  ", m)


if __name__ == "__main__":
    main()
