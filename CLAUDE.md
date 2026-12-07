# CLAUDE.md

Album a Day: a Wordle-style daily album recommender built on a Billboard 200 ranking model.
Static React app on GitHub Pages, fed by Python data scripts. All album data (blurbs included) is
generated up front for every album; there is no daily job.

Read first, depending on the task:

- [`README.md`](README.md): overview, data flow, secrets, deploys
- [`web/README.md`](web/README.md): app structure, state shape, layout rules, CSS conventions
- [`scripts/README.md`](scripts/README.md): data scripts, rebuilding the album list
- [`docs/ranking-model.md`](docs/ranking-model.md): how albums are scored and filtered

## Working with the user

- **Don't commit or push unless asked.** Every push to `main` deploys to the live site. Make the
  change, verify it on the local dev server, and say it's ready to view at http://localhost:5173.
- When asked to commit, list **every** change in the commit message body, not just a one-line summary.
- Only commit files you changed. Other agents may be working in the repo at the same time; leave their
  uncommitted files alone.
- `git pull --rebase --autostash` before pushing (other agents may have pushed).
- End commit messages with the `Co-Authored-By` trailer.

## Tests: required for every change

Every change ships with tests. When you add or change behavior, add or update the matching test file
in the same change, and run both suites before saying the work is done.

| Code                                  | Test file                                             | Runner                   |
| ------------------------------------- | ----------------------------------------------------- | ------------------------ |
| `rank_albums.py`, `build_app_data.py` | `tests/test_<module>.py`                              | pytest                   |
| `scripts/<name>.py`                   | `tests/test_<name>.py`                                | pytest                   |
| `web/src/<path>/<Name>.ts(x)`         | `web/src/<path>/<Name>.test.ts(x)` (next to the file) | Vitest + Testing Library |

- New script or module → new test file. New function or component → tests for it. Bug fix → a test
  that fails without the fix.
- Tests never touch the network or real data files: monkeypatch `http_json`/`get`/`search`/`token` in
  Python and use `tmp_path` for outputs; in the app, the fake `fetch` in `web/src/test/fixtures.ts`
  serves JSON by URL (edit `routes` per test) and `localStorage` is cleared before each test.
- Prefer pulling logic into small pure functions (like `lib/runtime.ts`, `extra_stats.chart_stats`) so
  it can be tested without rendering or I/O.
- Visual layout (no scrolling, panel sizes, iPhone fit) can't be covered by jsdom tests; still check it
  in a browser at the three sizes below.
- CI (`.github/workflows/ci.yml`) runs lint, format checks, type check, both test suites, data
  validation and the build. It runs on PRs and branches, and before every deploy of `main`; any
  failure blocks the deploy.

Before saying a change is done, run the same checks CI runs:

```sh
cd web && npm run check && npm run build      # typecheck + eslint + prettier + vitest, then build
ruff check . && ruff format --check . && python3 -m pytest -q && python3 scripts/validate_data.py
```

Fix formatting with `cd web && npm run format` and `ruff format .` rather than by hand.

## Commands

```sh
cd web && npm run dev      # dev server, http://localhost:5173 (?date=YYYY-MM-DD for any day)
cd web && npm test         # app tests (Vitest); npm run test:watch while working
cd web && npm run check    # typecheck + lint + format check + tests (what CI runs)
cd web && npm run format   # apply Prettier
ruff check . && ruff format .     # Python lint + format
python3 scripts/validate_data.py  # check web/public data files
cd web && npm run build    # type-check (tests included) + build
python3 -m pytest -q       # Python tests, from the repo root
pip install -r requirements.txt   # Python deps (pandas, numpy, scipy, pillow, pytest, ruff)
python3 scripts/blurbs.py --date YYYY-MM-DD --dry-run   # inspect the blurb prompt for a day's album
```

Python scripts run from the repo root and read keys from `.env` (gitignored; never print or commit it).

## Rules that are easy to break

- **Schedule is live data.** The day's album is `daily[(days since EPOCH "2026-12-02") mod daily.length]`, where `daily` is
  `collection.json` minus albums flagged `excluded` (`scripts/daily_excluded.json`, applied by `scripts/daily_exclusions.py`).
  Don't change `EPOCH`, reorder `web/public/collection.json`, or rebuild the list without the user agreeing
  to change everyone's schedule. Don't hand-edit `collection.json` (the one data file); change it with the
  scripts, which save through `album_data.update()` / `set_fields()` (locked, so scripts can run at once).
- **User data is only in localStorage** (`albumADay.v2`). Keep `AppState` backward compatible; add
  optional fields, and migrate in `lib/storage.ts` if the shape must change.
- **Heat is stored 0–100.** °F/°C are display-only (`lib/units.ts`).
- **The Today screen must never scroll**, and the stats grid must stay the same size as the blurb
  panel. After any layout change, check iPhone SE 375×667, iPhone 390×844 and desktop 1280×720.
- **`styles.css`: later rules win.** Search for every rule on a selector before changing it, and append
  new overrides at the end with a comment.
- iOS Home Screen: translucent status bar plus a web manifest (`web/index.html`); the page draws under the
  clock, so pad tops with `env(safe-area-inset-top)`, and don't add a status-bar color strip. iOS 26 fades
  the area under the clock using the page background color, so `lib/pageColor.ts` sets it to the color at
  the top of the current screen (`SKY_TOP` must match the `.page-sky` gradients). Use
  `var(--app-h, 100dvh)`, not `100dvh` (it works around an iOS 26 short-viewport bug).
- Album ids are `sha1(normalize(title)|normalize(performer))[:10]`; key new per-album data on them.
- Blurb prompt changes: test with `--id … --force --no-save` (prints, saves nothing) before regenerating real blurbs.
  Blurbs must stay short enough to fit the panel on an iPhone SE (about 55 words).
