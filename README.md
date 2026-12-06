# Album a Day

A daily album recommender built on Billboard 200 history. Everyone gets the same album on the same
calendar date, Wordle-style, drawn from the top 1,000 albums of a custom chart-performance ranking.
You rate each one on a cold-to-hot "heat" slider and build up a personal history.

**Live:** https://itayakad.github.io/billboard-album-a-day/

## How it fits together

```
billboard-200-1967-2026.csv        raw weekly Billboard 200 chart (committed)
        │
        ▼  rank_albums.py          scoring model → rankings.csv (+ excluded.csv)
        │
        ▼  build_app_data.py       top 1000 + iTunes art/links, fixed shuffle → web/public/collection.json
        │
        ├─ scripts/missing_art.py  covers iTunes missed (Deezer, Wikipedia) → artwork, genre
        ├─ scripts/spotify_ids.py  Spotify album links             → spotifyUrl
        ├─ scripts/extra_stats.py  chart span + track counts       → stats
        ├─ scripts/top_songs.py    most popular track (Deezer)     → topSong
        ├─ scripts/album_colors.py cover colors for the background → colors
        ├─ scripts/blurbs.py       AI blurb (Gemini + Wikipedia)   → blurb
        │
        │  One file, collection.json: each script fills its own fields on every album (saving
        │  under a lock, so scripts can run at once). All of it is generated up front for all 1,000 albums
        │  (validate_data.py fails on any gap); there is no daily job.
        │
        ▼  web/                    React app (Vite), static, deployed to GitHub Pages
```

Details: [`docs/ranking-model.md`](docs/ranking-model.md) (how albums are scored),
[`scripts/README.md`](scripts/README.md) (data scripts),
[`web/README.md`](web/README.md) (the app).

## Run the app locally

```sh
cd web
npm install
npm run dev            # http://localhost:5173
npm run dev -- --host  # also reachable from a phone on the same Wi-Fi
```

Add `?date=YYYY-MM-DD` to the URL to see any day's album.

## Tests

```sh
pip install -r requirements.txt && python3 -m pytest -q   # data scripts (tests/)
cd web && npm test                                       # app (Vitest, files next to the code)
```

Every change should come with tests: see the testing rules in [`CLAUDE.md`](CLAUDE.md#tests-required-for-every-change).

## CI/CD

| Workflow | When | What |
|---|---|---|
| `ci.yml` | pull requests, pushes to other branches, and before every deploy | Python: ruff lint + format check, pytest, data validation. App: type check, ESLint, Prettier check, Vitest, build |
| `pages.yml` | push to `main`, manual | runs CI → builds → deploys to Pages → **smoke test**: waits until the live `version.json` matches the new build, then checks the page and data files load (and warns if today's album has no blurb) |
| Dependabot | weekly | grouped update PRs for npm, pip and GitHub Actions; CI must pass before merging |

Run what CI runs, locally:

```sh
cd web && npm run check && npm run build
ruff check . && ruff format --check . && python3 -m pytest -q && python3 scripts/validate_data.py
```

## Deploys

- Every push to `main` runs the tests, then builds `web/` and deploys it to GitHub Pages
  (`.github/workflows/pages.yml`).
- Open apps reload themselves when a new deploy is live (`web/src/lib/autoUpdate.ts`), including iPhone
  Home Screen installs.

## Secrets

| Where | Name | Used for |
|---|---|---|
| local `.env` | `GEMINI_API_KEY` | blurbs (`scripts/blurbs.py`) |
| local `.env` | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | direct Spotify album links |
| local `.env` (optional) | `GEMINI_MODEL` | override the blurb model |

The GitHub secrets for these are no longer used by any workflow and can be deleted.

`.env` is gitignored. Never commit it.

## Rebuilding the data

```sh
python3 rank_albums.py                 # → rankings.csv, excluded.csv
python3 build_app_data.py --previous /tmp/old.json  # the album list (see warning below)
python3 scripts/extra_stats.py         # stats
python3 scripts/missing_art.py         # covers iTunes missed
python3 scripts/spotify_ids.py         # Spotify links (stops and saves if rate-limited)
python3 scripts/top_songs.py           # top songs (slow: ~1h for all 1000)
python3 scripts/album_colors.py        # colors
python3 scripts/blurbs.py              # blurbs (one Gemini call per missing album)
python3 scripts/validate_data.py       # fails if any album is missing anything
```

> ⚠️ Rebuilding the album list changes the live schedule if the ranking or seed changed. Read [`scripts/README.md`](scripts/README.md#rebuilding-the-album-list) first.

Python deps: `pip install -r requirements.txt` (pandas, numpy, scipy, pillow, pytest, ruff). The app needs Node 22.
