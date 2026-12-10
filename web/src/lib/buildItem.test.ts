// Tests for the build-item Edge Function's pure helpers (supabase/functions/_shared), which port the Python
// data scripts. chartParity.json holds Python's output (rank_albums.normalize ids, chart_history.run) to match.
import { describe, expect, it } from "vitest";
import parity from "../test/chartParity.json";
import {
  albumId,
  chartRun,
  chartStats,
  normalize,
  shrink,
  titleVariants,
} from "../../../supabase/functions/_shared/chart";
import swatches from "../test/coverSwatches.json";
import { palette, pickColors, sample } from "../../../supabase/functions/_shared/colors";
import { countAwards } from "../../../supabase/functions/_shared/awards";
import { clean, fill, isAlbumArticle, isArtistArticle, usable } from "../../../supabase/functions/_shared/blurb";

describe("build-item chart helpers", () => {
  it("makes the same album ids as the Python scripts", async () => {
    const ids = await Promise.all((parity.pairs as [string, string][]).map(([t, p]) => albumId(t, p)));
    expect(ids).toEqual(parity.ids);
    expect(normalize("  Sgt. Pepper's   Band!! ")).toBe("sgt peppers band");
  });

  it("builds the same chart run as chart_history.run", () => {
    expect(chartRun(parity.weeks)).toEqual(parity.run);
    expect(chartRun([])).toBeNull();
  });

  it("shrinks to the best rank per slice and counts stats", () => {
    expect(
      shrink(
        [
          [0, 50],
          [1, 3],
          [2, 7],
          [3, 100],
          [4, 9],
          [5, 9],
          [6, 2],
          [7, 40],
        ],
        4,
      ),
    ).toEqual([
      [1, 3],
      [2, 7],
      [4, 9],
      [6, 2],
    ]);
    const s = chartStats([
      { week: "2020-01-11", rank: 1 },
      { week: "2020-01-04", rank: 9 },
      { week: "2020-01-04", rank: 4 }, // same week twice: the better one
      { week: "2020-01-18", rank: 150 },
    ])!;
    expect(s).toEqual({
      peak: 1,
      weeks_charted: 3,
      weeks_top100: 2,
      stats: { weeks_at_1: 1, weeks_top10: 2, first: "2020-01-04", last: "2020-01-18" },
    });
  });

  it("tries the title without edition notes", () => {
    expect(titleVariants("Blonde (Deluxe Edition)")).toEqual(["Blonde (Deluxe Edition)", "Blonde"]);
    expect(titleVariants("Midnights - EP")).toEqual(["Midnights - EP", "Midnights"]);
    expect(titleVariants("Rumours")).toEqual(["Rumours"]);
  });
});

describe("build-item blurb helpers", () => {
  it("cleans and checks blurbs like blurbs.py", () => {
    const good =
      "Her second album moved from folk to synth-pop after she began working with producer Jack Antonoff in New York. " +
      "The layered drum machines replaced the acoustic guitars of her debut and set the sound for everything since. " +
      "Listen for the stacked vocals on the chorus of Midnight Rain.";
    expect(usable(clean(`**${good}**`))).toBe(true);
    expect(usable("Too short.")).toBe(false);
    expect(usable(good.replace(/\.$/, ""))).toBe(false); // must end a sentence
    expect(fill("{a} and {b}", { a: 1, b: "x" })).toBe("1 and x");
  });

  it("tells album articles from artist articles", () => {
    const album = "Rumours is the eleventh studio album by British-American rock band Fleetwood Mac, released in 1977.";
    const band = "Fleetwood Mac are a British-American rock band formed in London in 1967. Their album Rumours...";
    expect(isAlbumArticle(album, "Rumours", "Fleetwood Mac", "Rumours (album)")).toBe(true);
    expect(isArtistArticle(band)).toBe(true);
    expect(isAlbumArticle(band, "Rumours", "Fleetwood Mac", "Fleetwood Mac")).toBe(false);
  });
});

describe("build-item awards", () => {
  it("counts wins like movie_awards.py: the big groups once each, and the Oscars among them", () => {
    expect(countAwards(["Cannes Best Director Award"])).toEqual({ awards: 0, oscars: 0 });
    expect(
      countAwards([
        "Academy Award for Best Supporting Actor",
        "Academy Award for Best Sound Editing",
        "BAFTA Award for Best Supporting Actor",
        "Academy Award for Best Supporting Actor",
        "Saturn Award",
      ]),
    ).toEqual({ awards: 3, oscars: 2 });
  });
});

describe("build-item cover colors", () => {
  it("picks the same two colors as album_colors.py from the same palette", () => {
    for (const c of swatches as unknown as { swatches: [[number, number, number], number][]; py: string[] }[])
      expect(pickColors(c.swatches)).toEqual(c.py);
  });

  it("finds a cover's main colors and samples a 64x64 grid", () => {
    const red: [number, number, number][] = Array(300).fill([220, 30, 50]);
    const navy: [number, number, number][] = Array(100).fill([20, 30, 90]);
    const pal = palette([...red, ...navy], 6);
    expect(pal[0]).toEqual([[220, 30, 50], 300]);
    expect(pickColors(pal)).toEqual(["#dc1e32", "#141e5a"]);
    const rgba = new Uint8Array(4 * 100 * 100).fill(7);
    expect(sample(rgba, 100, 100)).toHaveLength(64 * 64);
  });
});
