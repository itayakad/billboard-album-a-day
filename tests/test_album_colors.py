import json

import album_colors as ac
from PIL import Image


def _img(regions):
    """Image made of (color, width) vertical stripes."""
    img = Image.new("RGB", (sum(w for _, w in regions), 50))
    x = 0
    for color, w in regions:
        img.paste(color, (x, 0, x + w, 50))
        x += w
    return img


def test_hex_color():
    assert ac.hex_color((226, 27, 56)) == "#e21b38"


def test_colorful_beats_white_border():
    # mostly red with a big white border: red should lead, white second
    cols = ac.pick_colors(ac.palette(_img([((255, 255, 255), 40), ((220, 20, 50), 60)])))
    r, g, b = (int(cols[0][i : i + 2], 16) for i in (1, 3, 5))
    assert r > 180 and g < 80 and b < 100
    assert cols[1] != cols[0]


def test_greyscale_cover_still_gets_colors():
    cols = ac.pick_colors(ac.palette(_img([((20, 20, 20), 70), ((200, 200, 200), 30)])))
    assert len(cols) == 2 and all(c.startswith("#") and len(c) == 7 for c in cols)


def test_single_color_cover():
    cols = ac.pick_colors(ac.palette(_img([((30, 60, 120), 100)])))
    assert cols[0] == cols[1] or len(cols) == 2


def test_resolve_skips_existing_and_missing_artwork(tmp_path, monkeypatch):
    out = tmp_path / "colors.json"
    out.write_text(json.dumps({"have": ["#000000", "#111111"]}))
    monkeypatch.setattr(ac, "OUT", out)
    monkeypatch.setattr(ac, "fetch_image", lambda url: _img([((10, 200, 30), 100)]))
    albums = [
        {"id": "have", "title": "A", "artwork": "https://x/600x600bb.jpg"},
        {"id": "new", "title": "B", "artwork": "https://x/600x600bb.jpg"},
        {"id": "noart", "title": "C", "artwork": None},
    ]
    assert ac.resolve(albums, [0, 1, 2]) == 1
    data = json.loads(out.read_text())
    assert data["have"] == ["#000000", "#111111"] and set(data) == {"have", "new"}


def test_colors_for_survives_download_errors(monkeypatch):
    monkeypatch.setattr(ac, "fetch_image", lambda url: (_ for _ in ()).throw(OSError("timeout")))
    assert ac.colors_for({"title": "X", "artwork": "https://x"}) is None


def test_prune_drops_albums_no_longer_listed(tmp_path, monkeypatch):
    out = tmp_path / "colors.json"
    out.write_text(json.dumps({"keep": ["#000000", "#111111"], "gone": ["#222222", "#333333"]}))
    monkeypatch.setattr(ac, "OUT", out)
    assert ac.prune([{"id": "keep"}]) == 1
    assert json.loads(out.read_text()) == {"keep": ["#000000", "#111111"]}
