import datetime as dt
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import boxoffice_weekends as bw  # noqa: E402


def row(rank, rl, title, weeks):
    cells = [rank, "-", f'<a href="/release/{rl}/?ref_=bo_we_table_1">{title}</a>', "$1", "-", "100", "-", "$1",
             "$1", weeks, "Studio", "true", "false"]  # fmt: skip
    return "<tr>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>"


PAGE = (
    "<h1>Domestic 2019 Weekend 17</h1><span>April 26-28, 2019</span><table><tr><th>Rank</th></tr>"
    + row("1", "rl1", "Avengers: Endgame", "1")
    + row("2", "rl2", "Captain Marvel &amp; Co", "8")
    + "<tr><td>Total</td></tr></table>"
)


def test_parses_every_film_on_a_weekend():
    assert bw.parse_weekend(PAGE) == [
        {"rank": 1, "release_id": "rl1", "title": "Avengers: Endgame", "weeks": 1},
        {"rank": 2, "release_id": "rl2", "title": "Captain Marvel & Co", "weeks": 8},
    ]
    assert bw.parse_weekend("<p>no chart</p>") == []


def test_weekend_friday_from_the_heading():
    assert bw.weekend_friday(PAGE) == dt.date(2019, 4, 26)
    assert bw.weekend_friday("<span>January 1-3, 1982</span>") == dt.date(1982, 1, 1)
    assert bw.weekend_friday("<span>December 31-January 2, 1983</span>") == dt.date(1982, 12, 31)
    assert bw.weekend_friday("<p>nothing</p>") is None


def test_year_weekend_ids_and_dedupe():
    page = '<a href="/weekend/1977W09/?ref_=x">b</a><a href="/weekend/1977W08/">a</a><a href="/weekend/1977W08/">a</a>'
    assert bw.year_weekends(page) == ["1977W08", "1977W09"]
    rows = [
        {"weekend": "2019-05-03", "rank": 2, "release_id": "rl2"},
        {"weekend": "2019-04-26", "rank": 1, "release_id": "rl1"},
        {"weekend": "2019-04-26", "rank": 1, "release_id": "rl1"},
    ]
    assert [(r["weekend"], r["rank"]) for r in bw.dedupe(rows)] == [("2019-04-26", 1), ("2019-05-03", 2)]


def test_get_uses_the_disk_cache(tmp_path, monkeypatch):
    (tmp_path / "weekend_2019W17.html").write_text("cached")
    monkeypatch.setattr(bw.urllib.request, "urlopen", lambda *a, **k: 1 / 0)
    assert bw.get(f"{bw.BASE}/weekend/2019W17/", cache=tmp_path) == "cached"


def test_occasions_lists_holiday_versions_of_that_weekend_only():
    page = (
        '<a href="/weekend/1983W26/occasion/us_july4_weekend/?ref_=x">'
        '<a href="/weekend/1983W26/occasion/us_july4_weekend/">'
        '<a href="/weekend/1983W27/occasion/other/">'
        '<option value="/weekend/1983W26/occasion/labor/">Labor</option>'
    )
    assert bw.occasions(page, "1983W26") == ["labor", "us_july4_weekend"]
    assert bw.occasions("", "1983W26") == []


def test_manual_rows_are_read_in_the_scraper_shape(tmp_path):
    f = tmp_path / "manual.csv"
    f.write_text("weekend,rank,release_id,title,weeks\n1983-12-23,2,rl1,Terms of Endearment,\n1983-12-23,1,rl2,X,4\n")
    rows = bw.manual(f)
    assert rows[0] == {
        "weekend": "1983-12-23",
        "rank": 2,
        "release_id": "rl1",
        "title": "Terms of Endearment",
        "weeks": None,
    }
    assert bw.dedupe(rows)[0]["rank"] == 1 and rows[1]["weeks"] == 4
    assert bw.manual(tmp_path / "missing.csv") == []
