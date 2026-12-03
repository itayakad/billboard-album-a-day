#!/usr/bin/env python3
"""Write web/public/extra_stats.json: weeks at #1 and weeks in the top 10 for every album in albums.json.

Kept separate from albums.json so it can be rebuilt independently. Keyed by album id
(same hash as build_app_data.py: sha1 of normalized "title|performer").
"""
import hashlib
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from rank_albums import MISSING_WEEK, normalize  # noqa: E402

df = pd.read_csv(ROOT / "billboard-200-1967-2026.csv", usecols=["chart_week", "current_week", "title", "performer"])
df["chart_week"] = pd.to_datetime(df["chart_week"])
df = df[df["chart_week"] != MISSING_WEEK]
key = normalize(df["title"]) + "|" + normalize(df["performer"])
df["id"] = key.map(lambda k: hashlib.sha1(k.encode()).hexdigest()[:10])
rank = df["current_week"].astype(int)

g = df.assign(no1=rank == 1, top10=rank <= 10).groupby("id")
stats = g.agg(weeks_at_1=("no1", "sum"), weeks_top10=("top10", "sum"),
              first=("chart_week", "min"), last=("chart_week", "max"))

# Track counts from the iTunes cache written by build_app_data.py (match on the chosen album URL).
tracks_by_url = {}
cache_path = ROOT / ".itunes_cache.json"
if cache_path.exists():
    for results in json.loads(cache_path.read_text()).values():
        for r in results or []:
            if r.get("collectionViewUrl") and r.get("trackCount"):
                tracks_by_url[r["collectionViewUrl"].split("?")[0]] = r["trackCount"]

albums = json.loads((ROOT / "web/public/albums.json").read_text())
out, missing = {}, 0
for a in albums:
    if a["id"] in stats.index:
        r = stats.loc[a["id"]]
        out[a["id"]] = {"weeks_at_1": int(r.weeks_at_1), "weeks_top10": int(r.weeks_top10),
                        "first": r["first"].strftime("%Y-%m-%d"), "last": r["last"].strftime("%Y-%m-%d")}
        t = tracks_by_url.get((a.get("appleUrl") or "").split("?")[0])
        if t:
            out[a["id"]]["tracks"] = int(t)
    else:
        missing += 1
(ROOT / "web/public/extra_stats.json").write_text(json.dumps(out, separators=(",", ":")))
print(f"wrote {len(out)} albums ({missing} not matched)")
