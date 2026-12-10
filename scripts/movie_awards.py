#!/usr/bin/env python3
"""Awards for the movie page's "Awards (Oscars)" tile: wins at the Oscars, Golden Globes, BAFTAs and the three big
festivals (Cannes Palme d'Or, Venice Golden Lion, Berlin Golden Bear), from Wikidata by IMDb id.

Wins recorded on the film, or on a person "for" the film (Heath Ledger's Oscar), each award counted once.
Writes movies/awards.json ({film_id: {"wins": n, "oscars": n}}); build_movie_data.py adds them to movies.json.

    python3 scripts/movie_awards.py [--only "The Dark Knight"] [--force]
"""

import argparse
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
MOVIES = ROOT / "movies"
OUT = MOVIES / "awards.json"
SPARQL = "https://query.wikidata.org/sparql?"
QUERY = """SELECT DISTINCT ?award ?awardLabel WHERE {
  ?film wdt:P345 "%s" .
  { ?film p:P166 ?st . ?st ps:P166 ?award . }
  UNION
  { ?person p:P166 ?st . ?st ps:P166 ?award ; pq:P1686 ?film . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}"""
GROUPS = ("Academy Award for", "Golden Globe Award for", "BAFTA Award for", "Palme d'Or", "Golden Lion", "Golden Bear")


def http_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "movie-a-day-data/1.0 (personal project)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def count(labels: list[str]) -> dict:
    """Wins from the reputable groups (each award once) and how many of them are Oscars."""
    wins = {lab for lab in labels if lab.startswith(GROUPS)}
    return {"wins": len(wins), "oscars": sum(lab.startswith("Academy Award for") for lab in wins)}


def awards(imdb_id: str) -> dict:
    res = http_json(SPARQL + urllib.parse.urlencode({"query": QUERY % imdb_id, "format": "json"}))
    return count([b["awardLabel"]["value"] for b in res["results"]["bindings"]])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="just this film_id or exact title")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--delay", type=float, default=1.0)
    a = ap.parse_args()
    cat = pd.read_csv(MOVIES / "catalogue.csv")
    ids = pd.read_csv(MOVIES / "rankings.csv").set_index("film_id")["imdb_id"]
    if a.only:
        cat = cat[(cat["film_id"] == a.only) | (cat["title"] == a.only)]
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    for fid, title in cat[["film_id", "title"]].itertuples(index=False):
        imdb = ids.get(fid)
        if (fid in out and not a.force) or not isinstance(imdb, str):
            continue
        try:
            out[fid] = awards(imdb)
        except Exception as e:  # keep going; a re-run picks up what's missing
            print(f"{title}: failed: {e}", file=sys.stderr)
            continue
        print(f"{title}: {out[fid]['wins']} ({out[fid]['oscars']})")
        OUT.write_text(json.dumps(out, indent=1) + "\n")
        time.sleep(a.delay)


if __name__ == "__main__":
    main()
