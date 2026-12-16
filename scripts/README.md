# Data scripts

Everything the app reads is one file, `web/public/collection.json`, produced by these scripts (plus
`build_app_data.py` at the repo root). Run them from the repo root. They read `.env` for keys where needed.

| Script | Sets (in each album of `collection.json`) | Run by |
|---|---|---|
| `../build_app_data.py` | the album list and order; `id`, `rank`, `title`, `performer`, chart fields, `artwork`, `appleUrl`, `genre`, `spotifySearchUrl` | you, rarely (see warning below) |
| `extra_stats.py` | `stats` (weeks at #1, weeks in the top 10, first/last chart week, track count) | you, after rebuilding the list |
| `missing_art.py` | `artwork`, `genre`, `stats.tracks` for albums iTunes didn't match | you, after rebuilding the list |
| `spotify_ids.py` | `spotifyUrl` | you, after rebuilding the list |
| `top_songs.py` | `topSong` (+ hand-picked `top_song_overrides.json`) | you, after rebuilding the list |
| `runtime.py` | `runtime`: total length in seconds for the Length stat (iTunes track lengths, checked against Deezer; hand fixes in `runtime_overrides.json`) | you, after rebuilding the list |
| `chart_history.py` | `chart`: the album's Billboard 200 run (best position per slice, ≤80 points) for the chart panel | you, after rebuilding the list |
| `previews.py` | `preview`: 30-second clip for the snippet game (iTunes URL, else a Deezer track id the app resolves at play time; hand fixes in `preview_overrides.json`) | you, after rebuilding the list |
| `daily_exclusions.py` | `excluded` (from hand-kept `daily_excluded.json`: albums never shown as album of the day, e.g. no audio preview; they stay in All Albums) | you, after editing `daily_excluded.json` |
| `album_colors.py` | `colors` | you, after rebuilding the list or `missing_art.py` |
| `blurbs.py` | `blurb`, `blurbSource`, `blurbModel` (+ hand-picked pages in `wiki_overrides.json`) | you, after rebuilding the list |
| `corrections.py` | fixed `title`, `performer`, `releaseYear` from hand-kept `corrections.json` (also applied by every build) | you, after editing `corrections.json` |
| `validate_data.py` | nothing (exit 1 on problems) | CI, before every deploy |

**Layout.** `collection.json` is a list of albums in schedule order, one per line (so a data change is a
one-line diff). Each script owns its own fields and saves through `album_data.update()` /
`album_data.set_fields()`, which lock the file, re-read it and change only those fields, so two scripts
running at once (a long blurb run and a Spotify backfill, say) never overwrite each other. Scripts load
albums with `album_data.load()`. `scripts/not_on_spotify.json` (hand-kept, `id -> "Title — Artist"`) lists
albums that aren't on Spotify; they keep the search link.

Nothing is generated on a schedule: every album has all its data (cover, Spotify link, top song, colors,
blurb) before it's ever shown, so any album can be opened from All Albums complete. Each script only
fills what's missing, so after a rebuild run them in the order above, then `validate_data.py`.

Tests for each script are in `tests/test_<script>.py` (run `python3 -m pytest -q` from the repo
root). They mock every network call and write only to temp dirs.

## Album ids

Albums are keyed by `id` = first 10 hex chars of `sha1(normalize(title) + "|" + normalize(performer))`,
using `normalize()` from `rank_albums.py`. The id is stable and doesn't reveal the rank. New per-album data goes on the album in `collection.json`.

## `build_app_data.py`: the album list

Takes the top 1,000 of `rankings.csv`, looks each up on the iTunes Search API (artwork, Apple Music link,
genre), then shuffles with a fixed seed (`--seed 20261203`). **The order of `collection.json` is the daily
schedule.** The app shows `daily[days since 2026-12-02 mod daily.length]`, where `daily` skips albums flagged `excluded`.

- iTunes allows ~20 calls a minute, so a cold run takes ~50 minutes. Responses are cached in
  `.itunes_cache.json` (gitignored), so re-runs are fast.
- Matches scoring under 0.6 are reported as `UNMATCHED` and get no artwork plus a search link. About 40 of
  the 1,000 currently have no art.
- `--no-itunes` skips lookups; `--limit N` for quick tests.

### Rebuilding the album list

Be careful: this file is live data.

- If the ranking changed (different filters, `--best-weeks`, new chart data), the set of 1,000 albums and
  the shuffle change, so **every future day's album changes** and users' history entries for past days
  may point at albums no longer in the list. (History stores the album id, so past days still resolve if
  the album is still in the top 1,000.)
- Always pass a copy of the current file as `--previous`: albums already in it keep every field the
  scripts added (Spotify link, stats, top song, colors, blurb); albums that left take theirs with them.
- **Smallest change (use this for a few albums in or out, e.g. a new manual exclusion):**
  `cp web/public/collection.json /tmp/old.json && python3 build_app_data.py --previous /tmp/old.json --keep-slots`.
  Every album still in the top 1,000 keeps its exact day; each album that left is replaced in its slot by
  the best-ranked newcomer, so only those days change.
- Safer rebuild after a bigger ranking change: pass the current file as `--previous` and pin the days already
  served with `--pin-days N` (N = days since 2026-12-02, plus one so tomorrow doesn't change under anyone).
  Pinned days keep their album; albums already in the old file keep all their data (only new albums hit
  iTunes). Copy the old file first, since `--out` overwrites it:
  `cp web/public/collection.json /tmp/old.json && python3 build_app_data.py --previous /tmp/old.json --pin-days 3`.
  `extra_stats.py` keeps known track counts when the iTunes cache is missing.
- Then fill the new albums with the scripts in the table above (`validate_data.py` lists anything still
  missing).

## `corrections.py`: fixing titles, artists and years

Chart titles and credits have quirks ("Dr. Dre -- 2001", "Bjork", "(Soundtrack)" suffixes), and
`releaseYear` is the Billboard debut year, which is a reissue year for albums that charted again later.
`corrections.json` (`id -> {title, performer, releaseYear, was}`) overrides them; `build_app_data.py`
applies it on every build, so a rebuild keeps the fixes. Ids don't change: they stay based on the chart
title. Add an entry there rather than editing `collection.json`.

## `extra_stats.py`

`chart_stats()`, `track_counts()` and `build()` are pure functions; `main()` does the file I/O. From the raw chart CSV and the iTunes cache, per album: first and last chart week (shown as "Time on
Chart"), weeks at #1, weeks in the top 10, and track count (from the matched iTunes album; deluxe
editions can inflate it). Fast; re-run any time.

## `top_songs.py`

Most popular track per album, by Deezer's track `rank` (Deezer's public API needs no key; Spotify no
longer returns track popularity to new apps). It reflects today's streaming, so older albums sometimes get
a deep cut instead of the era's hit.

- Matching: Deezer album with the same artist and title (accents folded, so "Bjork" finds "Björk").
  Failing that (soundtracks credited to "Soundtrack", renamed acts like the Dixie Chicks), any Deezer album
  with the title whose artist matches the iTunes album's artist **and** whose tracks mostly match the
  iTunes tracklist; that keeps out cover, piano and tribute albums that reuse the track names.
- `top_song_overrides.json` (`id -> {"album", "song"}`) is hand-picked for albums that still can't be
  matched reliably (mostly soundtracks and albums not on streaming, like Garth Brooks). It always wins.
  Add an entry here rather than editing `collection.json`.
- `python3 scripts/top_songs.py` fills every album missing a song (misses are retried each run), caching
  raw results in `.deezer_cache.json` (gitignored).

## `album_colors.py`

Two colors per cover for the tinted page background: `album id -> [primary, secondary]` as `#rrggbb`.
It downloads the 100×100 artwork, reduces it to 6 main colors, and ranks them by how common *and*
colorful they are (near-black and near-white rank low), so a red cover with a white border reads as
red. The secondary is the next color that differs clearly from the primary. The app darkens them
(`tint()` in `web/src/lib/colors.ts`), so these stay as the cover's real colors.

- `python3 scripts/album_colors.py` fills albums with artwork that have no colors yet everything (~1 minute, 8 parallel downloads);
  `--force` recomputes all. Needs Pillow.

## `spotify_ids.py`

Replaces the Spotify search link with the real album URL (`spotifyUrl`) using the client-credentials flow
(`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`). `python3 scripts/spotify_ids.py` fills every album
without one, saving every 25. Spotify bans heavy use for hours at a time: when it asks to wait more than
2 minutes the script saves and stops, so just run it again later.

Albums with no Spotify release at all (Garth Brooks, for one) are listed by hand in
`scripts/not_on_spotify.json` (`id -> "Title — Artist"`): the script skips them, they keep the Spotify
search link, and `validate_data.py` doesn't count them as missing. Only add an album after checking
Spotify by hand, since a miss can also be a matching problem.

## `missing_art.py`

For albums with `artwork: null` (iTunes found no match): the Deezer cover (1000×1000) and genre, or
failing that the cover from the infobox of the album's Wikipedia article (album covers are non-free
files, so it reads the infobox's `cover =` field rather than the pageimages API). The app's
`artwork.replace("600x600", …)` resizing leaves these URLs alone, which is fine.

## `blurbs.py`: the AI blurb

One Gemini request per album, grounded in Wikipedia, saved as the album's `blurb`.

1. Finds the album's own Wikipedia article (not the artist's or a disambiguation page): tries
   `Title (Artist album)`, `Title (album)`, `Title`, then search hits whose title contains the album name,
   and checks that the lead says it's an album. An article whose lead mentions the release year wins
   (so "Romeo & Juliet (1969)" gets the Nino Rota soundtrack, not the 1996 one). Also pulls the artist's
   article for context.
2. Prompts Gemini for exactly three sentences, 40–55 words: where the album sits in the artist's story,
   what it did to their sound, then "Listen for…" naming one song. No filler adjectives, chart talk, or
   invented facts; tone should match the album's mood.
3. `clean()` strips markdown and enforces a 60-word cap by dropping middle sentences, always keeping the
   closing "Listen for" sentence.
4. Saves `blurb`, `blurbSource` (the Wikipedia URL) and `blurbModel` on the album. `--no-save` only prints
   the result (use it to try prompt changes). `wiki_overrides.json` (`id -> Wikipedia page`) pins the
   article for albums the search can't find or gets wrong.

Models are tried in order: `GEMINI_MODEL` env, `gemini-3.5-flash-lite`, `gemini-flash-lite-latest`,
`gemini-flash-latest`, `gemini-3.5-flash`. Flash-lite comes first because the bigger models often return
503 "high demand".

```sh
python3 scripts/blurbs.py                         # every album without a blurb, in schedule order from today
python3 scripts/blurbs.py --limit 20              # only the next 20 missing
python3 scripts/blurbs.py --id c4dbf95ad3 --force # regenerate one album (repeatable)
python3 scripts/blurbs.py --id c4dbf95ad3 --force --no-save   # try a prompt change: print, don't save
python3 scripts/blurbs.py --date 2026-12-25 --dry-run   # that day's album: print the prompt, no API call
```

A failed album is reported and skipped; run it again to pick up whatever is still missing.

## `validate_data.py`

Checks every data file the app loads: valid JSON, required album fields and types, unique ids and
ranks, https artwork, real Spotify links, stats and songs keyed by known album ids, sane chart dates,
and blurbs named after an existing album id, with no markdown, a Wikipedia source, and at most 60 words
(`MAX_WORDS` in `blurbs.py`). It also fails if **any** album is missing a cover, Spotify link, top song,
colors or blurb, listing a few of each. Add a check here when you add a new data file or field.

## Movie chart runs: `boxoffice_weekends.py` → `movie_chart_history.py`

The movie version of the Billboard 200 pipeline above.

1. `boxoffice_weekends.py` scrapes Box Office Mojo's weekend chart, every weekend since 1982 (the first complete year: 1977-81 have only the #1 film on scattered weekends; until 1998 each
   weekend lists about the top 15-20, from 2002 the whole chart; one page each,
   listed by `/weekend/by-year/<year>/`), into `movies/boxoffice_weekends.csv`: weekend, rank, release id, title,
   weeks out. It is the raw table, like `billboard-200-1967-2026.csv`. Pages are cached in `movies/.bom_cache/`
   (gitignored) at ~4 s a request, so a run can stop and resume. Mojo refuses cloud machines: run it locally.
   On holiday weekends where the regular page is empty it reads the holiday version (`/occasion/…`). The two
   weekends Mojo has no chart for at all (Christmas and New Year's 1983) are entered by hand from The Numbers
   in `movies/boxoffice_manual.csv` and merged in.
2. `movie_chart_history.py` matches each film to its Mojo release (normalized title, opening within a year of
   the film's year, the earliest such release, so re-releases don't count; fixes in
   `movies/release_overrides.json`, `{film_id: "rl…" or null}`) and writes `movies/chart_runs.json`: each
   catalogue movie's run from the first to the last weekend in the top 50, gaps below it. Mojo files a
   re-release under the original release, so a run ends at its first gap of more than 8 weekends.
   `build_movie_data.py` merges it into `movies.json` as `chart`.
3. `sync_supabase.py` loads every ranked film's weekends as `movie_weeks`; the `build-item` function reads it
   for Fan Pick movies, as it reads `chart_weeks` for albums (`supabase/functions/_shared/boxoffice.ts` is the
   same run in TypeScript).

```sh
python3 scripts/boxoffice_weekends.py && python3 scripts/movie_chart_history.py && python3 scripts/build_movie_data.py
python3 scripts/sync_supabase.py --table movie_weeks   # needs LOAD_TOKEN
```
