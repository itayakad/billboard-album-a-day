import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import wiki_boxoffice as wb  # noqa: E402

TABLE = """{| class="wikitable sortable"
|+ Highest-grossing films of 1939
|-
! Rank !! Title !! Distributor !! Domestic rentals
|-
! style="text-align:center;"| '''1'''
| ''[[Gone with the Wind (film)|Gone with the Wind]]''
| [[Metro-Goldwyn-Mayer|MGM]]
| $20,000,000<ref name=V>{{cite news|publisher=[[Variety]]|quote=''x'' made $3.5 million}}</ref>
|-
! style="text-align:center;"| 2
| ''[[Mr. Smith Goes to Washington]]''
| [[Columbia Pictures|Columbia]]
| $3.5 million<ref name=V/>
|-
! 3
| ''No Money Film''
| Fox
| unknown
|}"""


OTHER_TABLE = "{|\n|-\n! Award !! Winner\n|-\n| Best Picture || x\n|}\n"  # no money column: skipped


def test_parse_table():
    assert wb.parse_table(OTHER_TABLE + TABLE) == [
        {"year_rank": 1, "title": "Gone with the Wind", "gross": 20_000_000},
        {"year_rank": 2, "title": "Mr. Smith Goes to Washington", "gross": 3_500_000},
    ]


def test_money_and_title():
    assert wb.money("{{US$|4.2 million}}") == 4_200_000
    assert wb.money("$1,234<ref>$9</ref>") == 1234
    assert wb.money("n/a") is None
    assert wb.title_of("'''1'''") is None
    assert wb.title_of("''Plain''") == "Plain"
