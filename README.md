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
        ▼  build_app_data.py       top 1000 + iTunes art/links, fixed shuffle → web/public/albums.json
        │
        ├─ scripts/extra_stats.py  chart span + track counts       → web/public/extra_stats.json
        ├─ scripts/top_songs.py    most popular track (Deezer)     → web/public/top_songs.json
        ├─ scripts/album_colors.py cover colors for the background → web/public/colors.json
        │
        ▼  daily GitHub Action     AI blurb (Gemini + Wikipedia)   → web/public/blurbs/YYYY-MM-DD.json
                                   Spotify album links             → albums.json (spotifyUrl)
                                   top songs + cover colors for the next few days
        │
        ▼  web/                    React app (Vite), static, deployed to GitHub Pages
```

Details: [`docs/ranking-model.md`](docs/ranking-model.md) (how albums are scored),
[`scripts/README.md`](scripts/README.md) (data scripts and the daily job),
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
| `pages.yml` | push to `main`, manual | runs CI → builds → deploys to Pages → **smoke test**: waits until the live `version.json` matches the new build, then checks the page and data files load (and warns if today's blurb is missing) |
| `daily-blurb.yml` | 06:00 UTC, manual | runs pytest → writes blurb / Spotify links / top songs → validates the data → commits → triggers a deploy. **On failure it opens (or comments on) a "Daily blurb job failed" issue.** |
| Dependabot | weekly | grouped update PRs for npm, pip and GitHub Actions; CI must pass before merging |

Run what CI runs, locally:

```sh
cd web && npm run check && npm run build
ruff check . && ruff format --check . && python3 -m pytest -q && python3 scripts/validate_data.py
```

## Deploys

- Every push to `main` runs the tests, then builds `web/` and deploys it to GitHub Pages
  (`.github/workflows/pages.yml`).
- The daily job (`.github/workflows/daily-blurb.yml`, 06:00 UTC) commits new data and triggers a deploy.
  Because it commits every day, **pull before you push**.
- Open apps reload themselves when a new deploy is live (`web/src/lib/autoUpdate.ts`), including iPhone
  Home Screen installs.

## Secrets

| Where | Name | Used for |
|---|---|---|
| GitHub secret + local `.env` | `GEMINI_API_KEY` | daily blurb |
| GitHub secret + local `.env` | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | direct Spotify album links |
| GitHub variable (optional) | `GEMINI_MODEL` | override the blurb model |

`.env` is gitignored. Never commit it.

## Rebuilding the data

```sh
python3 rank_albums.py                 # → rankings.csv, excluded.csv
python3 build_app_data.py              # → web/public/albums.json (slow first run: iTunes rate limit)
python3 scripts/extra_stats.py         # → web/public/extra_stats.json
python3 scripts/top_songs.py           # → web/public/top_songs.json (slow: ~1h for all 1000)
```

> ⚠️ Rebuilding `albums.json` changes the live schedule if the ranking or seed changed, and it drops the
> `spotifyUrl` fields the daily job added. Read [`scripts/README.md`](scripts/README.md#rebuilding-albumsjson) first.

Python deps: `pip install -r requirements.txt` (pandas, numpy, scipy, pillow, pytest, ruff). The app needs Node 22.
