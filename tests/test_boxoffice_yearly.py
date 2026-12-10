import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import boxoffice_yearly as by  # noqa: E402


def row(gr, title, ww, dom):
    return (f'<tr><td>1</td><td><a href="/releasegroup/{gr}/?ref_=x">{title}</a></td><td>{ww}</td><td>{dom}</td>'
            "<td>1%</td><td>$1</td><td>1%</td></tr>")  # fmt: skip


def test_parse_year():
    [r] = by.parse_year("<tr><th>Rank</th></tr>" + row("gr1", "Fast &amp; Furious", "$2,000", "$500"))
    assert r == {"group_id": "gr1", "title": "Fast & Furious", "gross": 2000, "domestic": 500}


def test_is_rerelease():
    for t in ("Titanic 2012 3D Release", "Jaws 2025 Re-release", "Star Wars 1997 Special Edition",
              "Top Gun 2026 Re-release (Top Gun 40th Anniversary)", "Avatar 2010 IMAX Release"):  # fmt: skip
        assert by.is_rerelease(t), t
    for t in ("2012", "Blade Runner 2049", "Titanic", "Wonder Woman 1984"):
        assert not by.is_rerelease(t), t


def test_top_originals_drops_rereleases_and_uses_domestic_before_1998():
    rows = [
        {"group_id": "a", "title": "Out of Africa", "gross": 224, "domestic": 87},
        {"group_id": "b", "title": "Back to the Future", "gross": 222, "domestic": 212},
        {"group_id": "c", "title": "Jaws 1985 Re-release", "gross": 300, "domestic": 300},
        {"group_id": "d", "title": "Tiny", "gross": 5, "domestic": None},
    ]
    old = by.top_originals(rows, 50, 1985)
    assert [r["title"] for r in old] == ["Back to the Future", "Out of Africa"]
    assert old[0]["gross"] == 212 and old[0]["basis"] == "domestic" and old[0]["year_rank"] == 1
    new = by.top_originals(rows, 2, 2010)
    assert [r["title"] for r in new] == ["Out of Africa", "Back to the Future"] and new[0]["basis"] == "worldwide"


def test_parse_year_strips_original_release_suffix():
    [r] = by.parse_year(row("gr2", "Knight and Day Original Release", "$5", "$2"))
    assert r["title"] == "Knight and Day"
