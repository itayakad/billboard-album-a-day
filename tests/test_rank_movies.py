import numpy as np
import pandas as pd
import pytest

import rank_movies as rm


def test_norm_title():
    s = pd.Series(["The Lord of the Rings: The Return of the King", "Fast & Furious", "A Quiet Place"])
    assert list(rm.norm_title(s)) == ["lord of the rings the return of the king", "fast and furious", "quiet place"]


def test_inflate_to_latest_year():
    cpi = pd.Series([50.0, 100.0], index=[1990, 2026])
    out = rm.inflate(pd.Series([10.0, 10.0]), pd.Series([1990, 2026]), cpi)
    assert list(out) == [20.0, 10.0]


def test_match_rt_by_title_and_year():
    films = pd.DataFrame(
        {"title": ["Titanic", "Dune", "Nowhere"], "year": [1997, 2021, 2000]}, index=["tt1", "tt2", "tt3"]
    ).rename_axis("film_id")
    rt = pd.DataFrame(
        {"rt_id": ["titanic_1953", "titanic", "dune_1984", "dune_2021"],
         "title": ["Titanic", "Titanic", "Dune", "Dune"], "year": [1953, 1997, 1984, 2021],
         "critic": [80, 88, 40, 83], "critic_n": [20, 300, 60, 400], "audience": [60, 69, 70, 90]}
    )  # fmt: skip
    m = rm.match_rt(films, rt)
    assert m.loc["tt1", "rt_id"] == "titanic" and m.loc["tt2", "rt_id"] == "dune_2021"
    assert pd.isna(m.loc["tt3", "rt_id"])


def test_match_rt_prefers_exact_year_then_most_reviews():
    films = pd.DataFrame({"title": ["Up"], "year": [2009]}, index=["tt1"]).rename_axis("film_id")
    rt = pd.DataFrame({"rt_id": ["a", "b", "c"], "title": ["Up"] * 3, "year": [2010, 2009, 2009],
                       "critic": [1, 2, 3], "critic_n": [999, 5, 50], "audience": [1, 2, 3]})  # fmt: skip
    assert rm.match_rt(films, rt).loc["tt1", "rt_id"] == "c"


def test_shrink_pulls_small_samples_to_mean():
    s = rm.shrink([100, 50], [5, 1000], 20)
    assert s[0] < 90 and s[1] == pytest.approx(50, abs=1)


def test_signal_z_keeps_missing():
    z = rm.signal_z(pd.Series([3.0, np.nan, 1.0]))
    assert z[0] > 0 > z[2] and np.isnan(z[1])


def test_blend_acclaim_lifts_but_never_lowers():
    f = pd.DataFrame(
        {"year": [2000] * 4, "boxoffice_adj": [4e9, 3e9, 2e9, 1e9], "critic": [10, 60, 50, 99],
         "critic_n": [300] * 4, "audience": [10, 60, 50, 99]},
        index=["hit", "b", "c", "classic"],
    )  # fmt: skip
    out = rm.blend(f, by_era=False)
    assert list(out.index[:2]) == ["hit", "classic"]  # the flop with the best reviews is lifted past b and c
    assert out.loc["hit", "score"] >= 1.1 * out.loc["hit", "boxoffice_z"]  # bad reviews cost nothing
    assert list(out["rank"]) == [1, 2, 3, 4]


def test_blend_formula_matches_album_model():
    f = pd.DataFrame(
        {"year": [2000] * 3, "boxoffice_adj": [3.0, 2.0, 1.0], "critic": [50.0, 99.0, np.nan],
         "critic_n": [300, 300, 0], "audience": [50.0, 99.0, np.nan]},
        index=["a", "b", "c"],
    )  # fmt: skip
    out = rm.blend(f, critic_weight=0.8, chart_share=0.5, by_era=False)
    for i in out.index:
        bo, ac = out.loc[i, "boxoffice_z"], out.loc[i, "acclaim_z"]
        assert out.loc[i, "score"] == pytest.approx(max(bo, 0.8 * ac) + 0.5 * bo)


def test_apply_fetched_fills_only_unmatched():
    films = pd.DataFrame(
        {"rt_id": ["x", None], "critic": [50.0, np.nan], "critic_n": [10.0, np.nan], "audience": [60.0, np.nan]},
        index=["tt1", "tt2"],
    )
    fetched = pd.DataFrame({"film_id": ["tt1", "tt2"], "rt_id": ["y", "z"], "critic": [99, 70], "critic_n": [5, 200],
                            "audience": [99, 80]})  # fmt: skip
    out = rm.apply_fetched(films, fetched)
    assert out.loc["tt1", "rt_id"] == "x" and out.loc["tt2", "rt_id"] == "z"
    assert out.loc["tt2", "critic"] == 70 and out.loc["tt2", "audience"] == 80


def test_era_of():
    eras = rm.era_of(pd.Series([1939, 1979, 1980, 1997, 2024, 2026]))
    assert list(eras) == ["1935-39", "1975-79", "1980-84", "1995-99", "2020-29", "2020-29"]


def test_era_relative_compares_within_era():
    f = pd.DataFrame(
        {"era": ["old", "old", "new", "new"], "boxoffice_adj": [1.0, 3.0, 10.0, 30.0],
         "critic_adj": [80.0, 90.0, 60.0, 70.0], "audience": [70.0, 80.0, 90.0, 98.0]}
    )  # fmt: skip
    rel = rm.era_relative(f, top_k=1)
    assert list(rel["boxoffice"]) == pytest.approx([1 / 3, 1, 1 / 3, 1])  # same share of its era's top
    assert list(rel["critic"]) == [-5, 5, -5, 5]
    assert list(rel["audience"]) == [-5, 5, -4, 4]  # a 98 in an inflated era is no better than an 80


def test_blend_by_era_removes_recent_inflation():
    f = pd.DataFrame(
        {"year": [1995, 1996, 2022, 2023], "boxoffice_adj": [1.0, 2.0, 10.0, 20.0],
         "critic": [90.0, 90.0, 90.0, 90.0], "critic_n": [100] * 4, "audience": [70.0, 80.0, 89.0, 99.0]},
        index=list("abcd"),
    )  # fmt: skip
    era = rm.blend(f, critic_weight=0)
    assert era.loc["b", "score"] == pytest.approx(era.loc["d", "score"])  # each tops its own era
    raw = rm.blend(f, by_era=False)
    assert raw.index[0] == "d"


def test_era_of_splits_on_basis():
    years = pd.Series([1939, 1976, 1977, 1997, 1998, 2026])
    basis = pd.Series(["rentals", "rentals", "domestic", "domestic", "worldwide", "worldwide"])
    assert list(rm.era_of(years, basis)) == ["1935-39 rentals", "1975-79 rentals", "1975-79 domestic",
                                             "1995-99 domestic", "1995-99 worldwide", "2020-29 worldwide"]  # fmt: skip


def test_film_id_stable():
    ids = rm.film_id(pd.Series(["The Matrix", "Matrix", "The Matrix"]), pd.Series([1999, 1999, 2000]))
    assert ids[0] == ids[1] != ids[2] and len(ids[0]) == 10


def test_load_films(tmp_path):
    (tmp_path / "boxoffice_bom.csv").write_text("year,year_rank,group_id,title,gross,domestic,basis\n"
                                                "1999,1,g,The Matrix,463,171,worldwide\n")  # fmt: skip
    (tmp_path / "boxoffice_wiki.csv").write_text("year,year_rank,title,gross\n1939,1,Gone with the Wind,20\n")
    f = rm.load_films(tmp_path)
    assert list(f["title"]) == ["Gone with the Wind", "The Matrix"]
    assert list(f["basis"]) == ["rentals", "worldwide"] and f.index.name == "film_id"


def test_match_imdb_by_title_or_original_title():
    films = pd.DataFrame({"title": ["Spirited Away", "Up"], "year": [2001, 2009]}, index=["f1", "f2"])
    films = films.rename_axis("film_id")
    imdb = pd.DataFrame({"imdb_id": ["tt1", "tt2", "tt3"], "title": ["Spirited Away", "Up", "Up"],
                         "original_title": ["Sen to Chihiro", "Up", "Up"], "year": [2001, 2009, 2009],
                         "imdb_rating": [8.6, 8.3, 5.0], "imdb_votes": [900_000, 1_100_000, 2_000]})  # fmt: skip
    m = rm.match_imdb(films, imdb)
    assert m.loc["f1", "imdb_id"] == "tt1" and m.loc["f2", "imdb_id"] == "tt2"  # most votes wins a tie


def test_era_means_use_each_years_top_10_only():
    # a deep pool (ranks 11+) of weak films must not lower the era mean a top-10 film is judged against
    f = pd.DataFrame(
        {"era": ["e"] * 4, "year_rank": [1, 2, 11, 12], "boxoffice_adj": [4.0, 3.0, 2.0, 1.0],
         "critic_adj": [90.0, 80.0, 10.0, 10.0], "audience": [90.0, 80.0, 10.0, 10.0],
         "imdb_rating": [9.0, 8.0, 1.0, 1.0], "imdb_votes": [100.0, 100.0, 1.0, 1.0]}
    )  # fmt: skip
    rel = rm.era_relative(f, top_k=2)
    assert list(rel["critic"]) == [5, -5, -75, -75]
    assert list(rel["imdb_rating"]) == [0.5, -0.5, -7.5, -7.5]
    assert rel["imdb_votes"][0] == pytest.approx(0) and rel["imdb_votes"][2] < 0


def test_acclaim_weights_sum_to_one():
    assert sum(rm.ACCLAIM.values()) == pytest.approx(1) and set(rm.ACCLAIM) < set(rm.SIGNALS)


def test_exclusion_rules(tmp_path):
    films = pd.DataFrame(
        {"title": ["This Is It", "Lost Film", "Jaws", "Up", "March of the Penguins"],
         "year": [2009, 1931, 1975, 2009, 2005],
         "genres": ["Documentary,Music", "Drama", "Thriller", "Animation", "Documentary"],
         "critic": [81, np.nan, 97, 98, 94], "imdb_rating": [7.2, np.nan, 8.1, 8.3, 7.5]},
        index=list("abcde"),
    )  # fmt: skip
    (tmp_path / "ex.csv").write_text("title,year,reason\nJaws,1976,test\n")
    (tmp_path / "keep.csv").write_text("title,year\nUp,2009\n")
    rule = rm.exclusion_rules(films, tmp_path / "ex.csv", tmp_path / "keep.csv")
    # concert film out; a plain documentary (March of the Penguins) stays
    assert rule.to_dict() == {"a": "performance", "b": "no-scores", "c": "manual", "d": "", "e": ""}
    films.loc["d", "critic"] = films.loc["d", "imdb_rating"] = np.nan
    rule = rm.exclusion_rules(films, tmp_path / "ex.csv", tmp_path / "keep.csv")
    assert rule["d"] == ""  # keep list rescues a rule's catch


def test_catalogue_skips_badly_reviewed_hits_and_caps_old_films():
    ranked = pd.DataFrame(
        {"title": ["old hit", "classic", "hit", "good", "classic2", "flop", "fine", "ok"],
         "acclaim_z": [0.5, 2.0, -0.8, 1.2, 1.5, -0.1, 0.0, 0.3],
         "year": [1950, 1965, 2000, 2000, 1960, 2000, 1970, 1990]},
        index=list("abcdefgh"),
    )  # fmt: skip
    # 4 spots, 25% old: one old film, the best-reviewed one that clears the bar; flops and old hits skipped
    out = rm.catalogue(ranked, size=4, old_share=0.25, old_min_acclaim=1.0)
    assert list(out["title"]) == ["classic", "good", "fine", "ok"]


def test_blend_age_penalty_is_the_same_for_every_old_film():
    f = pd.DataFrame(
        {"year": [1939, 1939, 1990], "boxoffice_adj": [9.0, 1.0, 5.0], "critic": [60.0, 99.0, 70.0],
         "critic_n": [100] * 3, "audience": [60.0, 99.0, 70.0]},
        index=["epic", "classic", "new"],
    )  # fmt: skip
    plain = rm.blend(f, by_era=False, age_penalty=0)
    aged = rm.blend(f, by_era=False, age_penalty=0.15)
    drop = plain["score"] - aged["score"]
    assert drop["epic"] == pytest.approx(0.15 * 3.1) == pytest.approx(drop["classic"]) and drop["new"] == 0


def test_signal_z_with_ref_places_others_without_moving_ref():
    v = pd.Series([90.0, 80.0, 70.0, 60.0, 85.0, np.nan], index=list("abcdxy"))
    ref = pd.Series([True, True, True, True, False, False], index=v.index)
    z = pd.Series(rm.signal_z(v, ref), index=v.index)
    alone = rm.signal_z(v[:4])
    assert np.allclose(z[:4], alone)  # the ref films score exactly as if ranked alone
    assert z["a"] > z["x"] > z["b"] and np.isnan(z["y"])  # x lands between 90 and 80


def test_canon_extras_adds_only_films_missing_from_box_office():
    films = pd.DataFrame({"title": ["Casablanca", "Jaws"], "year": [1943, 1975]})
    canon = pd.DataFrame(
        {"list": ["afi", "nfr", "afi", "oscar"], "title": ["Casablanca", "12 Angry Men", "12 Angry Men", "Memento"],
         "year": [1942, 1957, 1957, 2000]}
    )  # fmt: skip
    out = rm.canon_extras(films, canon)
    assert sorted(out["title"]) == ["12 Angry Men", "Memento"]  # Casablanca matches 1943 (year within one)
    assert out["gross"].isna().all() and out["year_rank"].isna().all()
    assert dict(zip(out["title"], out["basis"], strict=True)) == {"12 Angry Men": "rentals", "Memento": "worldwide"}


def test_blend_canon_extras_change_no_box_office_films_score():
    f = pd.DataFrame(
        {"year": [2000] * 4, "gross": [4e9, 3e9, 2e9, 1e9], "boxoffice_adj": [4e9, 3e9, 2e9, 1e9],
         "critic": [10, 60, 50, 99], "critic_n": [300] * 4, "audience": [10, 60, 50, 99]},
        index=["hit", "b", "c", "classic"],
    )  # fmt: skip
    before = rm.blend(f, by_era=False)
    extra = pd.DataFrame(
        {"year": [2000], "gross": [np.nan], "boxoffice_adj": [np.nan], "critic": [100], "critic_n": [300],
         "audience": [100]},
        index=["canon"],
    )  # fmt: skip
    after = rm.blend(pd.concat([f, extra]), by_era=False)
    assert np.allclose(after.loc[before.index, "score"], before["score"])
    assert after.loc["canon", "boxoffice_z"] == after.loc[before.index, "boxoffice_z"].min()  # lowest box office
    assert after.loc["canon", "rank"] < after.loc["b", "rank"]  # lifted past ordinary films by acclaim alone
