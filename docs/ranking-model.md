# Ranking model (`rank_albums.py`)

Turns 60 years of weekly Billboard 200 charts into one all-time ranking of albums. The app's
"Model Rank" is this ranking, and the daily albums are drawn from its top 1,000.

```sh
python3 rank_albums.py                    # → rankings.csv, excluded.csv
python3 rank_albums.py --best-weeks 52    # only count each album's best 52 weeks
```

## Steps

1. **Weekly percentile (censored).** Each chart week, rank *r* becomes a percentile on a virtual
   200-position chart: `p = (200 − r + 0.5) / 200`. Weeks where the chart listed fewer positions are
   "censored": a rank past the listed cutoff counts as 0.
2. **Probit points.** `points = max(0, Φ⁻¹(p))`. #1 ≈ 2.81, #10 ≈ 1.67, #50 ≈ 0.68, #100 ≈ 0.01, anything
   in the bottom half = 0. Top positions are worth far more than a long tail of low ones.
3. **Career sum.** An album's `raw` score is the sum of its weekly points (or only its best N weeks with
   `--best-weeks N`).
4. **Era adjustment.** Albums are grouped into 5-year eras by debut week (2025+ merged into `2020-29`).
   `adjusted = raw / benchmark`, where the benchmark is the mean (or `--era-stat median`) of that era's
   top 25 albums (`--top-k`). This stops eras with slower chart turnover from dominating.
5. **Log-normal Z.** `Z = standardized log(adjusted)`. Albums with `raw = 0` (never in the top 100) are
   dropped. `rankings.csv` is sorted by Z.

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

`rank, title, performer, debut_week, era, weeks_charted, weeks_top100, peak, raw, adjusted, Z`
