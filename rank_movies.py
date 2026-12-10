#!/usr/bin/env python3
"""All-time movie ranking: box office, Rotten Tomatoes critics and audience, IMDb rating and votes.

Inputs (all in movies/):
  boxoffice_bom.csv   1977+: each year's top 200 by original-run gross (scripts/boxoffice_yearly.py);
                      domestic before 1998, worldwide from 1998 (the site's early worldwide is domestic-only)
  boxoffice_wiki.csv  1930-1976: each year's top ~10 by rentals/gross from Wikipedia (scripts/wiki_boxoffice.py)
  rt_scores.csv   RT critic/audience scores (scripts/rt_scores.py)
  rt_fetched.csv  RT scores fetched for films the dataset misses (scripts/rt_fetch.py)
  imdb.csv        IMDb rating and vote count (scripts/imdb_scores.py)
  cpi.csv         US CPI by year (scripts/cpi.py)
  canon.csv       canon lists (scripts/canon_lists.py): for tuning the weights (scripts/tune_movies.py), and
                  canon films missing from both box office lists join the ranking (see Steps)
  exclusions.csv  films to leave out by hand (title,year,reason); keep_list.csv rescues rule false positives

Filters (before era means; removed films go to movies/excluded.csv with the rule): performance films
(concert films, stand-up, stunt reels; other documentaries stay), films with no critic score and no IMDb
rating, and exclusions.csv.

Steps:
  1. Box office = original-run gross x (CPI now / CPI in release year).
  2. Critic score shrunk toward the mean when based on few reviews: (score*n + mean*k) / (n + k).
  3. Each signal measured against the film's 5-year era (box office / era top-25 mean; scores minus era
     mean), then rank -> normal score over all films, so none swamps the others (--no-era: raw values).
     An era is split where the box office source changes (1977, 1998), so rentals, domestic and worldwide
     figures are never compared with each other.
     Era means use each year's top 10 only.
  4. Acclaim = weighted sum of the score signals' normal scores (ACCLAIM: 40% IMDb rating, 30% RT critics,
     15% IMDb votes, 15% RT audience; a missing one counts as average), ranked again into a normal score.
  5. Films before 1970 lose AGE_PENALTY (0.15) per decade before 1970, the same for every film.
  6. As in rank_albums: score = max(boxoffice_z, CRITIC_WEIGHT x acclaim_z) + CHART_SHARE x boxoffice_z.
     Box office is the base and acclaim can only lift a film, never lower it.
  7. Canon films (canon.csv) on neither box office list (flops that became classics: 12 Angry Men,
     Citizen Kane) join with the lowest box office score, like an album that charted low. Every signal is
     scored against the box office films only, so adding them changes no other film's score.

    python3 rank_movies.py
"""

import argparse
import hashlib
import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from rank_albums import rank_z

MODEL_VERSION = "3.1.0"
MOVIES = Path(__file__).resolve().parent / "movies"


def norm_title(s: pd.Series) -> pd.Series:
    s = s.fillna("").astype(str).str.lower().str.replace("&", "and")
    s = s.str.replace(r"^(the|a|an) ", "", regex=True).str.replace(r"[^\w\s]", "", regex=True)
    return s.str.replace(r"\s+", " ", regex=True).str.strip()


def inflate(gross: pd.Series, years: pd.Series, cpi: pd.Series) -> pd.Series:
    """Gross in today's dollars. `cpi` is indexed by year; the latest year is 'today'."""
    return gross * cpi.iloc[-1] / years.map(cpi)


def match_rt(films: pd.DataFrame, rt: pd.DataFrame) -> pd.DataFrame:
    """Attach RT scores by normalized title and release year (±1); ties go to the most-reviewed RT entry."""
    f = films.assign(key=norm_title(films["title"]))
    r = rt.assign(key=norm_title(rt["title"])).sort_values("critic_n", ascending=False)
    idx = films.index.name or "index"
    m = f.reset_index().merge(r, on="key", suffixes=("", "_rt"))
    m = m[(m["year_rt"] - m["year"]).abs() <= 1]
    m = m.assign(off=(m["year_rt"] - m["year"]).abs()).sort_values(["off", "critic_n"], ascending=[True, False])
    m = m.drop_duplicates(idx).set_index(idx)
    return films.join(m[["rt_id", "critic", "critic_n", "audience"]])


def apply_fetched(films: pd.DataFrame, fetched: pd.DataFrame) -> pd.DataFrame:
    """Fill RT scores from scripts/rt_fetch.py (keyed by film_id) for films the dataset didn't match."""
    f = films.copy()
    fx = fetched.drop_duplicates("film_id", keep="last").set_index("film_id").reindex(f.index)
    missing = f["critic"].isna() & f["audience"].isna() & fx["rt_id"].notna()
    for col in ("rt_id", "critic", "critic_n", "audience"):
        f.loc[missing, col] = fx.loc[missing, col]
    return f


def shrink(score, n, k, ref=None):
    """Pull a percentage toward the mean of all films (of the `ref` films, if given) when it rests on few
    reviews."""
    score = np.asarray(score, float)
    n = np.nan_to_num(np.asarray(n, float))
    pool = score if ref is None else score[np.asarray(ref, bool)]
    mean = np.nanmean(pool) if (~np.isnan(pool)).any() else 0.0
    return np.where(np.isnan(score), np.nan, (score * n + mean * k) / (n + k))


def signal_z(values: pd.Series, ref: pd.Series | None = None) -> np.ndarray:
    """Rank (highest = 1) -> normal score among films that have a value; NaN stays NaN.

    With `ref`, only the ref films set the scale: they score exactly as if ranked alone, and every other film
    takes the place its value would have among them (so adding films moves no ref film's score)."""
    if ref is None:
        has = values.notna()
        r = values.rank(ascending=False, method="average")
        return np.where(has, rank_z(r.fillna(1), max(int(has.sum()), 1)), np.nan)
    ref = ref.reindex(values.index, fill_value=False).astype(bool)
    rv = np.sort(values[ref].dropna().to_numpy())
    n = max(len(rv), 1)
    out = pd.Series(signal_z(values[ref]), index=values[ref].index).reindex(values.index)
    other = (~ref) & values.notna()
    v = values[other].to_numpy(float)
    greater = len(rv) - np.searchsorted(rv, v, side="right")
    ties = np.searchsorted(rv, v, side="right") - np.searchsorted(rv, v, side="left")
    rank = np.clip(greater + (ties + 1) / 2, 1, n)  # the average place it would share among the ref films
    out[other] = rank_z(rank, n)
    return out.to_numpy()


def film_id(title: pd.Series, year: pd.Series) -> pd.Series:
    """Stable id from normalized title + year (like album ids)."""
    keys = norm_title(title) + "|" + year.astype(str)
    return keys.map(lambda k: hashlib.sha1(k.encode()).hexdigest()[:10])


def era_of(years: pd.Series, basis: pd.Series | None = None) -> pd.Series:
    """5-year eras (2025+ joins 2020-29, as in rank_albums), split where the box office basis changes."""
    start = ((years // 5) * 5).clip(upper=2020)
    end = np.where(start == 2020, 2029, start + 4)
    era = start.astype(str) + "-" + pd.Series(end, index=years.index).astype(str).str[-2:]
    return era if basis is None else era + " " + basis.astype(str)


def load_films(movies: Path = MOVIES) -> pd.DataFrame:
    """Both box office sources as one table indexed by film_id: title, year, gross, basis."""
    bom = pd.read_csv(movies / "boxoffice_bom.csv")
    wiki = pd.read_csv(movies / "boxoffice_wiki.csv").assign(basis="rentals")
    f = pd.concat([wiki, bom], ignore_index=True)[["title", "year", "year_rank", "gross", "basis"]]
    f["film_id"] = film_id(f["title"], f["year"])
    return f.drop_duplicates("film_id").set_index("film_id")


def canon_extras(films: pd.DataFrame, canon: pd.DataFrame) -> pd.DataFrame:
    """Canon films on neither box office list (normalized title, year within 1), as rows to add: no gross,
    no year rank, and the box office basis their year would have."""
    have = set(zip(norm_title(films["title"]), films["year"], strict=True))
    c = canon.drop_duplicates(["title", "year"])
    keys = list(zip(norm_title(c["title"]), c["year"], strict=True))
    c = c[[not any((k, y + d) in have for d in (-1, 0, 1)) for k, y in keys]]
    c = c.assign(key=norm_title(c["title"])).drop_duplicates("key", keep="first")  # one per title (1942 vs 1943)
    out = pd.DataFrame(
        {
            "title": c["title"].to_numpy(),
            "year": c["year"].to_numpy(),
            "year_rank": np.nan,
            "gross": np.nan,
            "basis": np.where(c["year"] < 1977, "rentals", np.where(c["year"] < 1998, "domestic", "worldwide")),
        }
    )
    out["film_id"] = film_id(out["title"], out["year"])
    return out.drop_duplicates("film_id").set_index("film_id")


def match_imdb(films: pd.DataFrame, imdb: pd.DataFrame) -> pd.DataFrame:
    """Attach IMDb rating and vote count by title (or original title) + year (±1); ties go to the most voted."""
    idx = films.index.name or "index"
    i = pd.concat(
        [imdb.assign(key=norm_title(imdb["title"])), imdb.assign(key=norm_title(imdb["original_title"]))]
    ).drop_duplicates(["imdb_id", "key"])
    m = films.assign(key=norm_title(films["title"])).reset_index().merge(i, on="key", suffixes=("", "_i"))
    m = m.assign(off=(m["year_i"] - m["year"]).abs())
    m = m[m["off"] <= 1].sort_values(["off", "imdb_votes"], ascending=[True, False])
    m = m.drop_duplicates(idx).set_index(idx)
    cols = ["imdb_id", "imdb_rating", "imdb_votes"] + (["genres"] if "genres" in m else [])
    return films.join(m[cols])


def _listed(films: pd.DataFrame, path: Path) -> pd.Series:
    """Films named in a title,year CSV (normalized title, year within 1)."""
    if not path.exists():
        return pd.Series(False, index=films.index)
    lst = pd.read_csv(path)
    keys = set(zip(norm_title(lst["title"]), lst["year"], strict=True))
    t = norm_title(films["title"])
    return pd.Series(
        [any((k, y + d) in keys for d in (-1, 0, 1)) for k, y in zip(t, films["year"], strict=True)],
        index=films.index,
    )


def exclusion_rules(films: pd.DataFrame, exclusions: Path, keep: Path) -> pd.Series:
    """The rule that removes each film ('' = kept), applied before era means as in rank_albums.

    performance  IMDb genre Documentary plus Music or Comedy: concert films, stand-up specials and stunt reels
                 (Eras Tour, This Is It, Eddie Murphy: Raw, Jackass). Other documentaries (March of the Penguins,
                 Fahrenheit 9/11) are real features and stay.
    no-scores    no RT critic score and no IMDb rating: nothing to judge it on
    manual       listed in movies/exclusions.csv (title,year,reason)
    keep_list.csv (title,year) rescues films a rule caught wrongly; manual exclusions win over it.
    """
    rule = pd.Series("", index=films.index)
    genres = films["genres"] if "genres" in films else pd.Series("", index=films.index)
    g = genres.fillna("")
    rule[g.str.contains("Documentary") & g.str.contains("Music|Comedy")] = "performance"
    no_rating = films["imdb_rating"].isna() if "imdb_rating" in films else True
    rule[films["critic"].isna() & no_rating] = "no-scores"
    rule[_listed(films, keep)] = ""
    rule[_listed(films, exclusions)] = "manual"
    return rule


SIGNALS = ("boxoffice", "critic", "audience", "imdb_rating", "imdb_votes")
# Acclaim: how the four score signals combine. "Balanced" between critics and fans: matches the canon lists as well
# as the critic-heavier 2.0.0 weights (within-era AUC 0.880 vs 0.879) and ranks fan favourites the critics
# underrated (Interstellar, The Big Lebowski) closer to where audiences put them
ACCLAIM = {"critic": 0.30, "audience": 0.15, "imdb_rating": 0.40, "imdb_votes": 0.15}
# as in rank_albums: score = max(boxoffice_z, CRITIC_WEIGHT x acclaim_z) + CHART_SHARE x boxoffice_z
CRITIC_WEIGHT = 1.15  # acclaim slightly outweighs box office (scratch comparison of 12 settings, 2026-12-08)
CHART_SHARE = 0.10
# Every film from before 1970 (OLD_BEFORE) loses AGE_PENALTY points per decade, the same for all of them, so old
# films sit lower but keep their order among themselves (a per-signal discount hit some classics far harder than
# others: Gone with the Wind fell from #3 to #85 while City Lights stayed at #15)
AGE_PENALTY = 0.15
# The app's catalogue (the weekend movies): the top CATALOGUE_SIZE films whose acclaim is at least average, so a
# badly reviewed blockbuster can rank high but is never recommended
CATALOGUE_SIZE = 500
CATALOGUE_MIN_ACCLAIM = 0.0
# Films before OLD_BEFORE fill at most OLD_SHARE of the catalogue, and only well-reviewed ones (acclaim_z >=
# OLD_MIN_ACCLAIM): the classics people still watch, not the forgotten box-office hits of their day
OLD_BEFORE = 1970
OLD_SHARE = 0.10
OLD_MIN_ACCLAIM = 1.0


def catalogue(
    ranked: pd.DataFrame,
    size: int = CATALOGUE_SIZE,
    min_acclaim: float = CATALOGUE_MIN_ACCLAIM,
    old_before: int = OLD_BEFORE,
    old_share: float = OLD_SHARE,
    old_min_acclaim: float = OLD_MIN_ACCLAIM,
) -> pd.DataFrame:
    """The recommended movies, best first: no film with below-`min_acclaim` acclaim, and films from before
    `old_before` only up to `old_share` of the list and only with acclaim >= `old_min_acclaim`."""
    old = ranked["year"] < old_before
    n_old = int(size * old_share)
    olds = ranked[old & (ranked["acclaim_z"] >= old_min_acclaim)].head(n_old)
    news = ranked[~old & (ranked["acclaim_z"] >= min_acclaim)].head(size - len(olds))
    return ranked.loc[ranked.index.isin(olds.index) | ranked.index.isin(news.index)]


def era_relative(f: pd.DataFrame, top_k: int = 25, mean_depth: int = 10) -> pd.DataFrame:
    """Each signal measured against the film's era, then all films ranked together (as in rank_albums).

    Box office: gross / mean of the era's top-K grossers (worldwide box office grew far faster than
    inflation). Critic, audience and IMDb rating: points above the era's mean (RT's verified audience scores,
    2019+, run ~20 points higher than older ones). IMDb votes: log votes above the era's mean (old and brand-new
    films have fewer). Ranking within each era instead would cap small eras: the best of 40 films from the
    1930s could never score like the best of 250 from the 2010s.
    """
    era = f["era"]
    # era means come from each year's top `mean_depth` films only: pre-1977 years list ~10 films and later
    # years 50, and a deeper pool has a lower mean, which would make great old films look merely average
    ref = f["year_rank"] <= mean_depth if "year_rank" in f else pd.Series(True, index=f.index)

    def above_mean(col: pd.Series) -> pd.Series:
        return col - col.where(ref).groupby(era).transform("mean")

    bench = f.groupby(era)["boxoffice_adj"].transform(lambda s: s.nlargest(top_k).mean())
    return pd.DataFrame(
        {
            "boxoffice": f["boxoffice_adj"] / bench,
            "critic": above_mean(f["critic_adj"]),
            "audience": above_mean(f["audience"]),
            "imdb_rating": above_mean(f["imdb_rating"]) if "imdb_rating" in f else np.nan,
            "imdb_votes": above_mean(np.log(f["imdb_votes"])) if "imdb_votes" in f else np.nan,
        },
        index=f.index,
    )


def signal_zs(f: pd.DataFrame, critic_k: int = 20, by_era: bool = True) -> pd.DataFrame:
    """One normal score per signal (columns SIGNALS); NaN where a film has no value. Films with box office set
    every scale; canon extras (no box office) are placed on them and get the lowest box office score."""
    f = f.copy()
    ref = f["gross"].notna() if "gross" in f else pd.Series(True, index=f.index)
    f["critic_adj"] = shrink(f["critic"], f["critic_n"], critic_k, ref)
    f["era"] = era_of(f["year"], f["basis"] if "basis" in f else None)
    if by_era:
        rel = era_relative(f)
    else:
        raw = {"boxoffice": "boxoffice_adj", "critic": "critic_adj", "audience": "audience"}
        rel = pd.DataFrame({s: f[raw.get(s, s)] if raw.get(s, s) in f else np.nan for s in SIGNALS}, index=f.index)
    zs = pd.DataFrame({s: signal_z(rel[s].astype(float), ref) for s in SIGNALS}, index=f.index)
    if (~ref).any():
        zs.loc[~ref, "boxoffice"] = np.nanmin(zs.loc[ref, "boxoffice"])
    return zs


def blend(
    f: pd.DataFrame,
    critic_weight: float = CRITIC_WEIGHT,
    chart_share: float = CHART_SHARE,
    critic_k: int = 20,
    by_era: bool = True,
    acclaim: dict | None = None,
    age_penalty: float = AGE_PENALTY,
) -> pd.DataFrame:
    """The album model's blend (rank_albums step 6), with box office as the chart:
    score = max(boxoffice_z, critic_weight x acclaim_z) + chart_share x boxoffice_z.

    Box office is the base; acclaim (critic, audience, IMDb rating and votes, era-relative) can only lift a film,
    so a flop that became a classic (The Shawshank Redemption) ranks on its acclaim, while a hit keeps its box
    office whatever the reviews. Acclaim is the weighted sum of the score signals' normal scores (a missing one
    counts as average), ranked again into a normal score so it's on the same scale as box office.
    """
    acclaim = acclaim or ACCLAIM
    f = f.copy()
    ref = f["gross"].notna() if "gross" in f else pd.Series(True, index=f.index)
    f["critic_adj"] = shrink(f["critic"], f["critic_n"], critic_k, ref)
    f["era"] = era_of(f["year"], f["basis"] if "basis" in f else None)
    zs = signal_zs(f, critic_k, by_era)
    for s in SIGNALS:
        f[f"{s}_z"] = zs[s]
    raw = sum(w * np.nan_to_num(zs[s]) for s, w in acclaim.items()) / sum(acclaim.values())
    f["acclaim_z"] = signal_z(pd.Series(raw, index=f.index), ref)
    bo = np.nan_to_num(f["boxoffice_z"].to_numpy())
    decades_old = (OLD_BEFORE - f["year"]).clip(lower=0).to_numpy() / 10
    f["score"] = (
        np.maximum(bo, critic_weight * f["acclaim_z"].to_numpy()) + chart_share * bo - age_penalty * decades_old
    )
    f = f.sort_values("score", ascending=False)
    f.insert(0, "rank", np.arange(1, len(f) + 1))
    return f


def assemble(movies: Path = MOVIES) -> pd.DataFrame:
    """Every film with its box office (inflation-adjusted), RT and IMDb data: the input to blend()."""
    films = load_films(movies)
    if (movies / "canon.csv").exists():
        films = pd.concat([films, canon_extras(films, pd.read_csv(movies / "canon.csv"))])
    cpi = pd.read_csv(movies / "cpi.csv").set_index("year")["cpi"]
    films["boxoffice_adj"] = inflate(films["gross"], films["year"], cpi)
    films = match_rt(films, pd.read_csv(movies / "rt_scores.csv"))
    if (movies / "rt_fetched.csv").exists():
        films = apply_fetched(films, pd.read_csv(movies / "rt_fetched.csv"))
    if (movies / "imdb.csv").exists():
        films = match_imdb(films, pd.read_csv(movies / "imdb.csv"))
    return films


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--critic-prior", type=int, default=20, help="reviews' worth of pull toward the mean")
    ap.add_argument("--critic-weight", type=float, default=CRITIC_WEIGHT)
    ap.add_argument("--chart-share", type=float, default=CHART_SHARE)
    ap.add_argument("--no-era", action="store_true", help="score each signal against all films, not its era")
    a = ap.parse_args()
    films = assemble()
    rule = exclusion_rules(films, MOVIES / "exclusions.csv", MOVIES / "keep_list.csv")
    films[rule != ""].assign(rule=rule[rule != ""])[["title", "year", "rule"]].sort_values(["rule", "year"]).to_csv(
        MOVIES / "excluded.csv"
    )
    print(f"excluded: {rule[rule != ''].value_counts().to_dict()}")
    films = blend(films[rule == ""], a.critic_weight, a.chart_share, critic_k=a.critic_prior, by_era=not a.no_era)
    cols = ["rank", "title", "year", "era", "gross", "boxoffice_adj", "critic", "critic_n", "audience",
            "imdb_rating", "imdb_votes", "boxoffice_z", "acclaim_z", "score"]  # fmt: skip
    films.reset_index()[["rank", "film_id", "rt_id", "imdb_id"] + cols[1:]].to_csv(
        MOVIES / "rankings.csv", index=False, float_format="%.3f"
    )
    info = {
        "model_version": MODEL_VERSION,
        "generated": str(date.today()),
        "acclaim": ACCLAIM,
        "critic_weight": a.critic_weight,
        "chart_share": a.chart_share,
        "age_penalty": AGE_PENALTY,
        "critic_prior": a.critic_prior,
        "by_era": not a.no_era,
    }
    cat = catalogue(films)
    cat.reset_index()[["rank", "film_id", "title", "year"]].to_csv(MOVIES / "catalogue.csv", index=False)
    info["catalogue"] = {"size": CATALOGUE_SIZE, "min_acclaim": CATALOGUE_MIN_ACCLAIM, "old_before": OLD_BEFORE,
                         "old_share": OLD_SHARE, "old_min_acclaim": OLD_MIN_ACCLAIM}  # fmt: skip
    (MOVIES / "model_version.json").write_text(json.dumps(info, indent=2) + "\n")
    pd.set_option("display.width", 200)
    show = films[cols].head(50).copy()
    show[["gross", "boxoffice_adj"]] = (show[["gross", "boxoffice_adj"]] / 1e6).round()
    print(show.to_string(index=False))
    print(
        f"\n{len(films)} films, {films['critic'].notna().sum()} with RT critic, "
        f"{films['audience'].notna().sum()} with RT audience, {films['imdb_rating'].notna().sum()} with IMDb"
    )


if __name__ == "__main__":
    main()
