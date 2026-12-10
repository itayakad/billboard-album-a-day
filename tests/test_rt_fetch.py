import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import rt_fetch  # noqa: E402


def row(slug, title, year):
    return (f'<search-page-media-row release-year="{year}" tomatometer-score="9">'
            f'<a href="https://www.rottentomatoes.com/m/{slug}" slot="thumbnail"><img alt="{title}"/></a>')  # fmt: skip


def test_parse_search_and_pick():
    page = row("titanic_1953", "Titanic", 1953) + row("titanic", "Titanic", 1997) + row("titanic_2", "Titanic II", 1997)
    res = rt_fetch.parse_search(page)
    assert [r["slug"] for r in res] == ["titanic_1953", "titanic", "titanic_2"]
    assert rt_fetch.pick(res, "Titanic", 1997)["slug"] == "titanic"
    assert rt_fetch.pick(res, "Titanic: The Musical", 1998)["slug"] == "titanic"  # nearest-year fallback
    assert rt_fetch.pick(res, "Titanic", 1980) is None


def test_parse_movie():
    page = (
        '"audienceScore":{"bandedRatingCount":"250,000+ Ratings","scorePercent":"86%","title":"Popcornmeter"},'
        '"criticsScore":{"reviewCount":263,"scorePercent":"99%","title":"Tomatometer"}'
    )
    assert rt_fetch.parse_movie(page) == {"critic": 99, "critic_n": 263, "audience": 86, "audience_n": 250000}
    assert rt_fetch.parse_movie("")["critic"] is None


def test_parse_movie_skips_empty_placeholder_block():
    page = (
        '"criticsScore":{"reviewCount":0,"title":"Tomatometer"},"audienceScore":{"title":"Popcornmeter"},'
        '"criticsScore":{"reviewCount":180,"scorePercent":"79%"},'
        '"audienceScore":{"bandedRatingCount":"100,000+ Ratings","scorePercent":"72%"}'
    )
    assert rt_fetch.parse_movie(page) == {"critic": 79, "critic_n": 180, "audience": 72, "audience_n": 100000}


def test_worth_fetching_keeps_known_or_well_rated_films():
    import pandas as pd

    films = pd.DataFrame(
        {"imdb_votes": [80_000, 2_000, 2_000, None], "imdb_rating": [5.0, 7.5, 5.0, None]}, index=list("abcd")
    )
    keep = rt_fetch.worth_fetching(films, 50_000, 7.0)
    assert list(keep) == [True, True, False, True]
    assert rt_fetch.worth_fetching(films.drop(columns="imdb_votes"), 50_000, 7.0).all()
