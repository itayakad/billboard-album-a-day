import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import movie_awards  # noqa: E402


def test_count_keeps_reputable_groups_once():
    labels = [
        "Academy Award for Best Supporting Actor",
        "Academy Award for Best Supporting Actor",  # on the film and on the actor
        "Academy Award for Best Sound Editing",
        "Golden Globe Award for Best Supporting Actor – Motion Picture",
        "BAFTA Award for Best Actor in a Supporting Role",
        "MTV Movie Award for Best Villain",
        "Saturn Award for Best Supporting Actor",
    ]
    assert movie_awards.count(labels) == {"wins": 4, "oscars": 2}
    assert movie_awards.count(["Palme d'Or", "Golden Bear"]) == {"wins": 2, "oscars": 0}
    assert movie_awards.count([]) == {"wins": 0, "oscars": 0}


def test_awards_queries_by_imdb_id(monkeypatch):
    seen = []

    def fake(url):
        seen.append(url)
        return {"results": {"bindings": [{"awardLabel": {"value": "Academy Award for Best Picture"}}]}}

    monkeypatch.setattr(movie_awards, "http_json", fake)
    assert movie_awards.awards("tt6751668") == {"wins": 1, "oscars": 1}
    assert "tt6751668" in seen[0]
