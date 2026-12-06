#!/usr/bin/env python3
"""Rank every Billboard 200 album with a censored-percentile, era-adjusted, log-normal Z model."""

import argparse
import json
import re
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import norm

# Bump on any change that can reorder rankings.csv, and add a line to docs/ranking-model.md#changelog.
MODEL_VERSION = "2.1.0"
TOP100_ONLY_FROM = pd.Timestamp("2026-09-26")  # scraper broke: only top 100 listed
MISSING_WEEK = pd.Timestamp("1976-07-03")
N = 200
COMP_TITLE_RE = (
    r"\b(?:greatest|hits|best of|very best|collection|anthology|essential|chronicle|legend:"
    r"|anniversary|number ones|decade|retrospective|definitive|ultimate|the singles)"
)
REISSUE_KW = (
    r"(?:deluxe|remaster(?:ed)?|anniversary edition|expanded edition|reissue"
    r"|legacy edition|special edition)"
)
VA_TITLE_RE = r"^now\b|\b(?:tribute|songs of)\b"


def normalize(s: pd.Series) -> pd.Series:
    s = s.fillna("").str.lower()
    s = s.str.replace(r"[^\w\s]", "", regex=True)
    return s.str.replace(r"\s+", " ", regex=True).str.strip()


def weekly_points(rank, positions, curve=1.0):
    """Step 1+2: virtual top-200 percentile -> max(0, probit) ** curve. Ranks past the cutoff are censored (0).

    curve > 1 makes top positions worth disproportionately more (1.5: #1 = 4.70, #3 = 3.36, #10 = 2.16).
    """
    rank = np.asarray(rank, dtype=float)
    positions = np.asarray(positions, dtype=float)
    p = (N - rank + 0.5) / N
    pts = np.maximum(0.0, norm.ppf(np.clip(p, 1e-12, 1 - 1e-12))) ** curve
    return np.where(rank <= positions, pts, 0.0)


def rank_z(rank, n):
    """Rank 1..n -> normal score, so chart and critic ranks share one scale."""
    return norm.ppf(1 - (np.asarray(rank, dtype=float) - 0.5) / n)


def eligible_weight(years, lists):
    """Total weight of critic lists an album released in `year` could have appeared on."""
    years = np.asarray(years, dtype=float)
    return sum(np.where((years >= r.from_year) & (years <= r.to_year), r.weight, 0.0) for r in lists.itertuples())


def apply_critics(ranked, points, lists, weight=1.0, prior=2.5):
    """Step 6: blend the chart ranking with a critic score (best of the two signals).

    points: title, performer, points (Σ list_weight × (n − rank + 1)/n), release_year.
    critic = points / (eligible list weight + prior); the prior keeps brand-new albums, eligible for few lists,
    from maxing out. score = max(chart_z, weight × critic_z) + 0.25 × chart_z, so a critic entry can only help.
    """
    out = ranked.copy()
    out["chart_rank"] = out["rank"]
    n = len(out)
    pts = points.assign(key=normalize(points["title"]) + "\x1f" + normalize(points["performer"]))
    pts = pts.drop_duplicates("key").set_index("key")
    key = normalize(out["title"]) + "\x1f" + normalize(out["performer"])
    year = key.map(pts["release_year"]).fillna(pd.to_datetime(out["debut_week"]).dt.year).astype(float)
    out["critic_score"] = key.map(pts["points"]) / (eligible_weight(year, lists) + prior)
    out["critic_rank"] = out["critic_score"].rank(ascending=False, method="first")
    chart_z = rank_z(out["chart_rank"], n)
    critic_z = np.where(out["critic_score"].notna(), weight * rank_z(out["critic_rank"].fillna(n), n), -np.inf)
    out["score"] = np.maximum(chart_z, critic_z) + 0.25 * chart_z
    out = out.sort_values(["score", "chart_rank"], ascending=[False, True]).reset_index(drop=True)
    out["rank"] = np.arange(1, n + 1)
    out["critic_rank"] = out["critic_rank"].astype("Int64")
    return out


def _keys(path):
    ex = pd.read_csv(path, dtype=str)
    return set(normalize(ex["title"]) + "\x1f" + normalize(ex["performer"]))


def base_title(title: str) -> str:
    """Strip a re-release suffix: '(Deluxe)', ': 25th Anniversary Edition', ' - Remastered', trailing 'Deluxe'."""
    kw = REISSUE_KW
    t = re.sub(rf"\s*[\(\[][^\)\]]*{kw}[^\)\]]*[\)\]]", "", title, flags=re.I)
    t = re.sub(rf"\s*(?::|\s[-\u2013\u2014]\s)[^:]*{kw}.*$", "", t, flags=re.I)
    t = re.sub(rf"\s*\b(?:\d+(?:st|nd|rd|th)\s+)?{kw}\b(?:\s+(?:edition|version))?", "", t, flags=re.I)
    return t.strip(" -:,")


def rerelease_mask(albums):
    t = albums["title"].fillna("")
    perf = normalize(albums["performer"])
    taylors = t.str.contains("(Taylor's Version)", case=False, regex=False)
    cand = t.str.contains(REISSUE_KW, case=False, regex=True)
    base_key = normalize(t[cand].map(base_title)) + "\x1f" + perf[cand]
    has_orig = base_key.isin(set(albums.index)) & (base_key != base_key.index.to_series())
    return taylors | pd.Series(has_orig, index=t[cand].index).reindex(albums.index, fill_value=False)


def filter_compilations(albums, exclusions_path, keep_path, compilations=True):
    """Drop compilations and re-releases; write them with the matching rule to excluded.csv."""
    t, p = albums["title"].fillna(""), albums["performer"].fillna("")
    rule = pd.Series("", index=albums.index)
    r0 = rerelease_mask(albums)
    rule[r0] = "re-release"
    if not compilations:
        out = albums[r0].assign(rule="re-release").sort_values("raw", ascending=False)
        out[["title", "performer", "debut_week", "peak", "weeks_charted", "raw", "rule"]].to_csv(
            "excluded.csv", index=False, float_format="%.3f"
        )
        print(f"Re-release filter: excluded {r0.sum()} albums -> excluded.csv")
        return albums[~r0]
    is_stage_or_film = p.str.contains(r"soundtrack|\bcast\b", case=False, regex=True)
    r1 = t.str.contains(COMP_TITLE_RE, case=False, regex=True) & ~is_stage_or_film
    r2 = p.str.lower().str.strip().eq("various artists") & t.str.contains(VA_TITLE_RE, case=False, regex=True)
    manual_keys = _keys(exclusions_path)
    r3 = albums.index.isin(manual_keys)
    for mask, name in ((r1, "1:title"), (r2, "2:various-artists"), (r3, "3:manual")):
        rule = rule.where(~mask, rule.where(rule == "", rule + "+") + name)
    keep = albums.index.isin(_keys(keep_path))
    hit = r0 | ((rule != "") & ~(keep & ~r3))
    missing = manual_keys - set(albums.index)
    if missing:
        print(f"WARNING: manual exclusions not found: {sorted(k.replace(chr(31), ' / ') for k in missing)}")
    out = albums[hit].assign(rule=rule[hit]).sort_values("raw", ascending=False)
    out[["title", "performer", "debut_week", "peak", "weeks_charted", "raw", "rule"]].to_csv(
        "excluded.csv", index=False, float_format="%.3f"
    )
    print(
        f"Compilation + re-release filter: excluded {hit.sum()} albums "
        f"({(out['raw'] > 0).sum()} with raw > 0) -> excluded.csv; by rule: {out['rule'].value_counts().to_dict()}"
    )
    return albums[~hit]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", default="billboard-200-1967-2026.csv")
    ap.add_argument("--out", default="rankings.csv")
    ap.add_argument("--era-stat", choices=["mean", "median"], default="mean")
    ap.add_argument("--keep-compilations", action="store_true", help="disable the compilation filter")
    ap.add_argument("--exclusions", default="exclusions.csv")
    ap.add_argument("--keep-list", default="keep_list.csv", help="albums never excluded (false positives)")
    ap.add_argument("--top-k", type=int, default=25, help="era benchmark uses the top K albums by raw")
    ap.add_argument("--best-weeks", type=int, default=None, help="sum only an album's top N weekly points")
    ap.add_argument("--curve", type=float, default=1.5, help="weekly points = probit ** curve")
    ap.add_argument("--critics", default="critics/critic_points.csv", help="per-album critic list points")
    ap.add_argument("--critic-lists", default="critics/lists.csv", help="critic list weights and year coverage")
    ap.add_argument("--critic-weight", type=float, default=1.0, help="exchange rate of critic vs chart signal")
    ap.add_argument("--new-album-prior", type=float, default=2.5, help="added to eligible weight (damps new albums)")
    ap.add_argument("--no-critics", action="store_true", help="chart-only ranking")
    args = ap.parse_args()

    df = pd.read_csv(args.csv, usecols=["chart_week", "current_week", "title", "performer"])
    df["chart_week"] = pd.to_datetime(df["chart_week"])
    df = df[df["chart_week"] != MISSING_WEEK].copy()
    df["rank"] = df["current_week"].astype(int)

    df["positions"] = df.groupby("chart_week")["rank"].transform("max")
    df.loc[df["chart_week"] >= TOP100_ONLY_FROM, "positions"] = N

    df["key"] = normalize(df["title"]) + "\x1f" + normalize(df["performer"])
    df["pts"] = weekly_points(df["rank"], df["positions"], args.curve)

    if args.best_weeks:
        wk_rank = df.groupby("key")["pts"].rank(method="first", ascending=False)
        df["pts_sum"] = np.where(wk_rank <= args.best_weeks, df["pts"], 0.0)
    else:
        df["pts_sum"] = df["pts"]

    # Step 3: career sums
    g = df.groupby("key")
    albums = pd.DataFrame(
        {
            "debut_week": g["chart_week"].min(),
            "weeks_charted": g["chart_week"].nunique(),
            "weeks_top100": df[df["rank"] <= 100].groupby("key")["chart_week"].nunique(),
            "peak": g["rank"].min(),
            "raw": g["pts_sum"].sum(),
        }
    )
    albums["weeks_top100"] = albums["weeks_top100"].fillna(0).astype(int)
    # (compilation filter applied below, before era benchmarks)
    # display names: most common spelling
    names = df.groupby(["key", "title", "performer"]).size().reset_index(name="n")
    names = names.sort_values("n", ascending=False).drop_duplicates("key").set_index("key")
    albums = albums.join(names[["title", "performer"]])

    albums = filter_compilations(albums, args.exclusions, args.keep_list, compilations=not args.keep_compilations)

    start = ((albums["debut_week"].dt.year // 5) * 5).clip(upper=2020)  # 2025+ merged into 2020-29
    end = np.where(start == 2020, 2029, start + 4)
    albums["era"] = start.astype(str) + "-" + pd.Series(end, index=albums.index).astype(str).str[-2:]

    pos = albums["raw"] > 0
    era_norm = albums[pos].groupby("era")["raw"].apply(lambda s: s.nlargest(args.top_k).agg(args.era_stat))
    albums["adjusted"] = albums["raw"] / albums["era"].map(era_norm)

    # Step 4: log-normal -> Z
    dropped = int((~pos).sum())
    ranked = albums[pos].copy()
    log_adj = np.log(ranked["adjusted"])
    ranked["Z"] = (log_adj - log_adj.mean()) / log_adj.std(ddof=0)

    ranked = ranked.sort_values("Z", ascending=False).reset_index(drop=True)
    ranked.insert(0, "rank", np.arange(1, len(ranked) + 1))
    ranked["debut_week"] = ranked["debut_week"].dt.date
    use_critics = not args.no_critics
    if use_critics:
        lists = pd.read_csv(args.critic_lists)
        ranked = apply_critics(
            ranked, pd.read_csv(args.critics), lists, weight=args.critic_weight, prior=args.new_album_prior
        )
    cols = [
        "rank",
        "title",
        "performer",
        "debut_week",
        "era",
        "weeks_charted",
        "weeks_top100",
        "peak",
        "raw",
        "adjusted",
        "Z",
    ]
    if use_critics:
        cols += ["chart_rank", "critic_score", "critic_rank", "score"]
    ranked[cols].to_csv(args.out, index=False, float_format="%.4f")
    params = {k: getattr(args, k) for k in ("curve", "era_stat", "top_k", "best_weeks", "keep_compilations")}
    if use_critics:
        params |= {"critic_weight": args.critic_weight, "new_album_prior": args.new_album_prior}
        params["critic_lists"] = lists[["key", "weight", "from_year", "to_year"]].to_dict("records")
    info = {"model_version": MODEL_VERSION, "generated": str(date.today()), "critics": use_critics, "params": params}
    Path(args.out).with_name("model_version.json").write_text(json.dumps(info, indent=2) + "\n")

    pd.set_option("display.width", 200)
    pd.set_option("display.max_colwidth", 40)
    print(f"Model v{MODEL_VERSION}, curve = {args.curve}, critics = {'on' if use_critics else 'off'}")
    print(f"Top 50 (era benchmark = {args.era_stat} of top {args.top_k}, best_weeks = {args.best_weeks or 'all'}):")
    print(ranked[cols].head(50).to_string(index=False, float_format=lambda x: f"{x:.3f}"))

    print("\n=== Sanity checks ===")
    print(
        "Step-2 points:",
        {r: round(float(weekly_points([r], [200], args.curve)[0]), 2) for r in (1, 10, 50, 100, 101, 200)},
    )
    print(f"Albums total: {len(albums)}, dropped (raw = 0, never top 100): {dropped}, ranked: {len(ranked)}")
    era_tbl = albums.groupby("era").agg(albums=("raw", "size"), albums_raw_pos=("raw", lambda s: (s > 0).sum()))
    era_tbl["mean_raw(raw>0)"] = albums[pos].groupby("era")["raw"].mean()
    era_tbl[f"benchmark(top{args.top_k})"] = era_norm
    print(era_tbl.round(2).to_string())
    print(f"Z mean = {ranked['Z'].mean():.4f}, Z std = {ranked['Z'].std(ddof=0):.4f}")
    print(f"\nWrote {args.out}")


if __name__ == "__main__":
    main()
