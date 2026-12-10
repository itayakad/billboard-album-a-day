#!/usr/bin/env python3
"""Find the movie-ranking weights that best agree with the canon lists (movies/canon.csv).

Accuracy = within-era AUC: the chance that a canon film outranks a non-canon film released in the same era
(era as in rank_movies). Comparing only within eras matters: the National Film Registry takes films 10+ years
old and all lists lean old, so a whole-list comparison would just reward age. Every weight combination on a
0.05 grid (summing to 1) is scored on each list; the reported pick maximizes the mean over the lists, and a
leave-one-list-out check shows whether weights tuned on two lists still hold on the third.

    python3 scripts/tune_movies.py
"""

import itertools
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from rank_movies import MOVIES, SIGNALS, assemble, era_of, norm_title, signal_zs  # noqa: E402


def canon_labels(films: pd.DataFrame, canon: pd.DataFrame) -> pd.DataFrame:
    """One boolean column per list: is the film on it (normalized title, year within 1)."""
    f = films.assign(key=norm_title(films["title"])).reset_index()
    c = canon.assign(key=norm_title(canon["title"]))
    m = f.merge(c, on="key", suffixes=("", "_c"))
    m = m[(m["year_c"] - m["year"]).abs() <= 1]
    idx = films.index.name or "index"
    out = pd.DataFrame(False, index=films.index, columns=sorted(canon["list"].unique()))
    for name, g in m.groupby("list"):
        out.loc[g[idx].unique(), name] = True
    return out


def era_auc(score: np.ndarray, label: np.ndarray, era: np.ndarray) -> float:
    """Mean within-era AUC, each era weighted by its number of canon films."""
    total, weight = 0.0, 0
    for e in np.unique(era):
        s, y = score[era == e], label[era == e]
        pos, neg = s[y], s[~y]
        if len(pos) == 0 or len(neg) == 0:
            continue
        ranks = pd.Series(np.concatenate([pos, neg])).rank().to_numpy()
        auc = (ranks[: len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg))
        total += auc * len(pos)
        weight += len(pos)
    return total / weight if weight else float("nan")


def grid(n_signals: int, step: float = 0.05):
    k = round(1 / step)
    for combo in itertools.product(range(k + 1), repeat=n_signals - 1):
        if sum(combo) <= k:
            yield np.array([*combo, k - sum(combo)]) / k


def evaluate(z: np.ndarray, labels: pd.DataFrame, era: np.ndarray, weights_list) -> pd.DataFrame:
    rows = []
    for w in weights_list:
        score = z @ w
        rows.append({**dict(zip(SIGNALS, w, strict=True)),
                     **{c: era_auc(score, labels[c].to_numpy(), era) for c in labels.columns}})  # fmt: skip
    return pd.DataFrame(rows)


def main() -> None:
    films = assemble()
    labels = canon_labels(films, pd.read_csv(MOVIES / "canon.csv"))
    era = era_of(films["year"], films["basis"]).to_numpy()
    z = np.nan_to_num(signal_zs(films)[list(SIGNALS)].to_numpy())
    lists = list(labels.columns)
    print("canon films in the pool:", labels.sum().to_dict())

    single = evaluate(z, labels, era, np.eye(len(SIGNALS)))
    print("\nEach signal alone (within-era AUC; 0.5 = no better than chance):")
    print(single.set_index(pd.Index(SIGNALS))[lists].round(3).to_string())

    res = evaluate(z, labels, era, list(grid(len(SIGNALS))))
    res["mean"] = res[lists].mean(axis=1)
    print("\nBest weights (mean over lists):")
    print(res.sort_values("mean", ascending=False).head(10).round(3).to_string(index=False))
    current = evaluate(z, labels, era, [np.array([0.4, 0.3, 0.3, 0, 0])]).assign(mean=lambda d: d[lists].mean(axis=1))
    print("\n40/30/30 RT-only:", current[lists + ["mean"]].round(3).to_dict("records")[0])

    print("\nLeave one list out (tune on the others, test on it):")
    for held in lists:
        others = [c for c in lists if c != held]
        best = res.loc[res[others].mean(axis=1).idxmax()]
        print(f"  {held}: weights {dict(best[list(SIGNALS)].round(2))} -> {held} AUC {best[held]:.3f}"
              f" (best possible {res[held].max():.3f})")  # fmt: skip


if __name__ == "__main__":
    main()
