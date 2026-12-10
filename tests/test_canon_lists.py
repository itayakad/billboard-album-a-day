import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import canon_lists as cl  # noqa: E402

NFR = """{|class="wikitable sortable"
|-
! Film title !! Film type !! Year of release
|-
|''[[3:10 to Yuma (1957 film)|3:10 to Yuma]]''
|Narrative feature
|align="center"|1957
|-
|''[[Jaws (film)]]''
|Narrative feature
|align="center"|1975
|}"""

OSCARS = """{| class="wikitable"
|-
! [[1994 in film|1994]]<br />{{small|[[67th Academy Awards|(67th)]]}}
| '''''[[Forrest Gump]]'''''
|-
| ''[[Pulp Fiction]]''
|-
! [[1995 in film|1995]]
| ''[[Braveheart]]''
|}"""


def test_parse_rows():
    assert cl.parse_rows(NFR) == [{"title": "3:10 to Yuma", "year": 1957}, {"title": "Jaws", "year": 1975}]


def test_parse_oscars_carries_year_down():
    assert cl.parse_oscars(OSCARS) == [
        {"title": "Forrest Gump", "year": 1994},
        {"title": "Pulp Fiction", "year": 1994},
        {"title": "Braveheart", "year": 1995},
    ]
