# Data scripts

Everything the app reads lives in `web/public/` and is produced by these scripts (plus
`build_app_data.py` at the repo root). Run them from the repo root. They read `.env` for keys where needed.

| Script | Writes | Run by |
|---|---|---|
| `../build_app_data.py` | `web/public/albums.json` | you, rarely (see warning below) |
| `extra_stats.py` | `web/public/extra_stats.json` | you, after rebuilding `albums.json` |
| `top_songs.py` | `web/public/top_songs.json` | daily job (a few days ahead) or you (full backfill) |
| `spotify_ids.py` | `spotifyUrl` fields in `albums.json` | daily job (a few days ahead) or you (full backfill) |
| `album_colors.py` | `web/public/colors.json` | daily job (a few days ahead) or you (full backfill) |
| `daily_blurb.py` | `web/public/blurbs/YYYY-MM-DD.json` | daily job |
| `validate_data.py` | nothing (exit 1 on problems) | CI and the daily job, before committing data |

Tests for each script are in `tests/test_<script>.py` (run `python3 -m pytest -q` from the repo
root). They mock every network call and write only to temp dirs.

## Album ids

Every file keys albums by `id` = first 10 hex chars of `sha1(normalize(title) + "|" + normalize(performer))`,
using `normalize()` from `rank_albums.py`. The id is stable and doesn't reveal the rank. Any new
per-album data file should key on it too.

## `build_app_data.py`: the album list

Takes the top 1,000 of `rankings.csv`, looks each up on the iTunes Search API (artwork, Apple Music link,
genre), then shuffles with a fixed seed (`--seed 20261203`). **The order of `albums.json` is the daily
schedule.** The app shows `albums[days since 2026-12-02 mod 1000]`.

- iTunes allows ~20 calls a minute, so a cold run takes ~50 minutes. Responses are cached in
  `.itunes_cache.json` (gitignored), so re-runs are fast.
- Matches scoring under 0.6 are reported as `UNMATCHED` and get no artwork plus a search link. About 40 of
  the 1,000 currently have no art.
- `--no-itunes` skips lookups; `--limit N` for quick tests.

### Rebuilding `albums.json`

Be careful: this file is live data.

- If the ranking changed (different filters, `--best-weeks`, new chart data), the set of 1,000 albums and
  the shuffle change, so **every future day's album changes** and users' history entries for past days
  may point at albums no longer in the list. (History stores the album id, so past days still resolve if
  the album is still in the top 1,000.)
- It drops the `spotifyUrl` fields added by `spotify_ids.py`. Backfill afterwards with
  `python3 scripts/spotify_ids.py`, or merge the old fields in.
- Re-run `extra_stats.py` afterwards. `top_songs.json` and blurbs are keyed by id/date and survive.
- Safer rebuild after a ranking change: pass the current file as `--previous` and pin the days already
  served or blurbed with `--pin-days N` (N = days since 2026-12-02 + days with a blurb file ahead).
  Pinned days keep their album; albums already in the old file reuse its artwork, links and `spotifyUrl`
  (only new albums hit iTunes). Copy the old file first, since `--out` overwrites it:
  `cp web/public/albums.json /tmp/old.json && python3 build_app_data.py --previous /tmp/old.json --pin-days 3`.
  `extra_stats.py` keeps known track counts when the iTunes cache is missing.
- To change as little as possible (e.g. after excluding a few albums), add `--keep-order`: every album
  still in the top 1,000 keeps its exact day and only the freed days get the newcomers.
- Then drop data for albums that left the list (validation fails otherwise):
  `python3 scripts/top_songs.py --prune && python3 scripts/album_colors.py --prune`. The daily job fills in
  top songs, colors and Spotify links for new albums a few days ahead.

## `extra_stats.py`

`chart_stats()`, `track_counts()` and `build()` are pure functions; `main()` does the file I/O. From the raw chart CSV and the iTunes cache, per album: first and last chart week (shown as "Time on
Chart"), weeks at #1, weeks in the top 10, and track count (from the matched iTunes album; deluxe
editions can inflate it). Fast; re-run any time.

## `top_songs.py`

Most popular track per album, by Deezer's track `rank` (Deezer's public API needs no key; Spotify no
longer returns track popularity to new apps). It reflects today's streaming, so older albums sometimes get
a deep cut instead of the era's hit.

- `resolve(albums, indices)` fills only albums missing from `top_songs.json`. The daily job calls it for
  today plus 3 days.
- `python3 scripts/top_songs.py` backfills everything (slow, ~1 hour), caching raw results in
  `.deezer_cache.json` (gitignored).

## `album_colors.py`

Two colors per cover for the tinted page background: `album id -> [primary, secondary]` as `#rrggbb`.
It downloads the 100×100 artwork, reduces it to 6 main colors, and ranks them by how common *and*
colorful they are (near-black and near-white rank low), so a red cover with a white border reads as
red. The secondary is the next color that differs clearly from the primary. The app darkens them
(`tint()` in `web/src/lib/colors.ts`), so these stay as the cover's real colors.

- `resolve(albums, indices)` fills albums with artwork that have no colors yet. The daily job calls
  it for today plus 3 days.
- `python3 scripts/album_colors.py` backfills everything (~1 minute, 8 parallel downloads);
  `--force` recomputes all. Needs Pillow.

## `spotify_ids.py`

Replaces the Spotify search link with the real album URL (`spotifyUrl`) using the client-credentials flow
(`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`). Daily job: today plus 3 days. Run directly to backfill all.

## `daily_blurb.py`: the AI blurb

One Gemini request per day, grounded in Wikipedia.

1. Finds the album's own Wikipedia article (not the artist's): tries `Title (Artist album)`,
   `Title (album)`, `Title`, then search hits whose title contains the album name, and checks that the
   lead says it's an album. Also pulls the artist's article for context.
2. Prompts Gemini for exactly three sentences, 40–55 words: where the album sits in the artist's story,
   what it did to their sound, then "Listen for…" naming one song. No filler adjectives, chart talk, or
   invented facts; tone should match the album's mood.
3. `clean()` strips markdown and enforces a 60-word cap by dropping middle sentences, always keeping the
   closing "Listen for" sentence.
4. Writes `{date, albumId, title, performer, blurb, source (Wikipedia URL), model, generatedAt}`.

Models are tried in order: `GEMINI_MODEL` env, `gemini-3.5-flash-lite`, `gemini-flash-lite-latest`,
`gemini-flash-latest`, `gemini-3.5-flash`. Flash-lite comes first because the bigger models often return
503 "high demand".

```sh
python3 scripts/daily_blurb.py                       # today + tomorrow (UTC), skip existing
python3 scripts/daily_blurb.py --date 2026-12-25     # a specific day (repeatable)
python3 scripts/daily_blurb.py --date 2026-12-25 --force   # regenerate
python3 scripts/daily_blurb.py --date 2026-12-25 --dry-run # print the prompt, no API call
```

Without `--date`, it also runs the Spotify, top-song and cover-color lookups for the next few days. Neither can fail
the run.

## `validate_data.py`

Checks every data file the app loads: valid JSON, required album fields and types, unique ids and
ranks, https artwork, real Spotify links, stats and songs keyed by known album ids, sane chart dates,
and blurbs whose date matches the file name, whose album id exists, that have no markdown, a Wikipedia
source, and at most 60 words (`MAX_WORDS` in `daily_blurb.py`). Add a check here when you add a new
data file or field.

## The daily job (`.github/workflows/daily-blurb.yml`)

Runs at 06:00 UTC (before any time zone reaches the new date) and on manual dispatch. It runs the
Python tests, then `daily_blurb.py`, then `validate_data.py`, and only then commits `blurbs/`, `albums.json`,
`top_songs.json` and `colors.json` as "album-a-day bot", then
starts the Pages deploy explicitly (pushes made with `GITHUB_TOKEN` don't trigger other workflows).

If any step fails, it opens a "Daily blurb job failed" issue (or comments on the open one).

To redo a bad blurb: GitHub → Actions → "Daily album blurb" → Run workflow → enter the date.
