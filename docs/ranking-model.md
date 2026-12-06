# Ranking model (`rank_albums.py`)

Turns 60 years of weekly Billboard 200 charts into one all-time ranking of albums. The app's
"Model Rank" is this ranking, and the daily albums are drawn from its top 1,000.

```sh
python3 rank_albums.py                    # → rankings.csv, excluded.csv, model_version.json
python3 rank_albums.py --best-weeks 52    # only count each album's best 52 weeks
python3 rank_albums.py --no-critics       # chart-only ranking (steps 1–5)
```

## Steps

1. **Weekly percentile (censored).** Each chart week, rank *r* becomes a percentile on a virtual
   200-position chart: `p = (200 − r + 0.5) / 200`. Weeks where the chart listed fewer positions are
   "censored": a rank past the listed cutoff counts as 0.
2. **Probit points, curved.** `points = max(0, Φ⁻¹(p)) ^ curve` with `--curve 1.5` (default). #1 ≈ 4.70,
   #3 ≈ 3.36, #10 ≈ 2.16, #50 ≈ 0.56, anything in the bottom half = 0. The curve makes top spots (especially
   weeks at #1) worth disproportionately more than a long run lower down. `--curve 1` is the plain probit.
3. **Career sum.** An album's `raw` score is the sum of its weekly points (or only its best N weeks with
   `--best-weeks N`).
4. **Era adjustment.** Albums are grouped into 5-year eras by debut week (2025+ merged into `2020-29`).
   `adjusted = raw / benchmark`, where the benchmark is the mean (or `--era-stat median`) of that era's
   top 25 albums (`--top-k`). This stops eras with slower chart turnover from dominating.
5. **Log-normal Z.** `Z = standardized log(adjusted)`. Albums with `raw = 0` (never in the top 100) are
   dropped. This is the chart ranking (`chart_rank`).
6. **Critic blend.** `critics/critic_points.csv` holds each album's points from the critic lists in
   `critics/lists.csv`: `Σ list_weight × (n − list_rank + 1) / n`. Then
   `critic = points / (eligible + prior)`, where `eligible` is the total weight of the lists the album's
   release year could appear on (so a 1971 album isn't compared against lists that only cover the 2000s), and
   `prior` (`--new-album-prior 2.5`) stops a brand-new album that topped its one eligible list from maxing out.
   Chart rank and critic rank are both turned into normal scores (`Φ⁻¹(1 − (rank − 0.5)/N)`) and blended:
   `score = max(chart_z, W × critic_z) + 0.25 × chart_z` with `W = --critic-weight 1.0`. Albums on no list
   keep their chart score, and a critic entry can only lift an album, never lower it. `rankings.csv` is sorted
   by `score`.

## Filters (before era benchmarks)

Everything removed is written to `excluded.csv` with the rule that caught it.

| Rule | What it removes |
|---|---|
| `re-release` | Taylor's Version albums, and deluxe / remastered / anniversary editions **when the original album is also in the data** |
| `1:title` | Compilation-style titles (greatest hits, best of, anthology, collection…), except soundtracks and cast albums |
| `2:various-artists` | Various-artists series such as *Now That's What I Call Music* and tributes |
| `3:manual` | Albums listed in `exclusions.csv` |

`keep_list.csv` rescues false positives (albums a title rule caught wrongly). Manual exclusions win
over the keep list. `--keep-compilations` turns off everything except the re-release rule.

## Data quirks handled in code

- `MISSING_WEEK` (1976-07-03) is missing from the source data and skipped.
- From `TOP100_ONLY_FROM` (2026-09-26) the scraper only captured the top 100; those weeks are treated as
  200-position charts so ranks 1–100 score normally.
- Albums are matched on normalized `title|performer` (lowercase, no punctuation). The most common
  spelling is used for display.

## Output columns (`rankings.csv`)

`rank, title, performer, debut_week, era, weeks_charted, weeks_top100, peak, raw, adjusted, Z,
chart_rank, critic_score, critic_rank, score` (the last four only with critics on).

`model_version.json` records the model version, run date and every parameter, including the critic lists.

## Critic lists

`critics/lists.csv` lists each source with its weight and the release years it covers. The lists were
pulled from MusicBrainz series and albumoftheyear.org, matched to chart albums on title + artist, and
summed into `critics/critic_points.csv` (a snapshot, one row per matched album). To change a weight or the
year coverage, edit `lists.csv`; changing which albums are on a list means regenerating `critic_points.csv`.

## Versioning

`MODEL_VERSION` in `rank_albums.py` is bumped on any change that can reorder `rankings.csv` (major: new
signal or step; minor: changed parameter or list; patch: data fix), with a line in the changelog below.

## Changelog

- **2.2.0** (2026-12-06): a review of all 1,000 albums for non-original releases. Added to `exclusions.csv`:
  hits compilations (Hot Rocks 1964-1971, Golden Bisquits, Endless Summer, The Beatles 1962-1966 and 1967-1970,
  Hey Jude, Living in the Past, The Highlights, The Legend of Johnny Cash), soundtracks built mostly from
  existing songs (The Graduate, Forrest Gump, Easy Rider, American Graffiti, Guardians of the Galaxy: Awesome
  Mix Vol. 1, Coyote Ugly, Miami Vice, Cocktail, City of Angels, Pretty Woman, Armageddon), various-artist
  live sets (Woodstock, The Concert for Bangla Desh), comedy records (Revenge, Los Cochinos, Big Bambu) and a
  2010 reissue duplicating Are You Experienced. 22 days change to the next-ranked albums
  (`build_app_data.py --keep-slots`); every other day keeps its album.

- **2.1.0** (2026-12-04): Jane Fonda's Workout Record added to `exclusions.csv` (a various-artists
  workout compilation, not on streaming). Anita Baker's Giving You the Best That I Got enters the top 1,000
  and takes its day (Nov 23, 2027); every other day keeps its album (`build_app_data.py --keep-slots`).

- **2.0.0** (2026-12-04): weekly points curve 1.5; critic blend from 12 lists + year-end aggregates
  (2007–2026), critic weight 1.0, new-album prior 2.5. 791 of the previous top 1,000 stay in the top 1,000.
- **1.0.0** (2026-12-02): chart-only model (steps 1–5, curve 1.0); the ranking the daily schedule launched with.
