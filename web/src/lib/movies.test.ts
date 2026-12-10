import { describe, expect, it } from "vitest";
import { MOVIES, MOVIE_TITLES } from "../test/fixtures";
import { formatMoney, isWeekend, movieForDate, movieShareText, searchMovies, weekendIndex } from "./movies";

describe("movie schedule", () => {
  it("knows weekends", () => {
    expect(["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"].map(isWeekend)).toEqual([false, true, true, false]);
  });

  it("counts weekend days since the epoch (Wed Dec 2, 2026)", () => {
    expect(weekendIndex("2026-12-02")).toBe(0);
    expect(weekendIndex("2026-12-05")).toBe(0); // the first Saturday
    expect(weekendIndex("2026-12-06")).toBe(1);
    expect(weekendIndex("2026-12-12")).toBe(2);
    expect(weekendIndex("2026-12-20")).toBe(5);
  });

  it("gives each weekend day the next movie, cycling, and none on weekdays", () => {
    const two = [MOVIES[0], { ...MOVIES[0], id: "m2" }];
    expect(movieForDate(two, "2026-12-05")?.id).toBe("m1");
    expect(movieForDate(two, "2026-12-06")?.id).toBe("m2");
    expect(movieForDate(two, "2026-12-12")?.id).toBe("m1");
    expect(movieForDate(two, "2026-12-07")).toBeNull();
    expect(movieForDate([], "2026-12-05")).toBeNull();
    // excluded movies (too few stills) are skipped by the schedule
    const withOut = [MOVIES[0], { ...MOVIES[0], id: "x", excluded: true }, { ...MOVIES[0], id: "m2" }];
    expect(movieForDate(withOut, "2026-12-06")?.id).toBe("m2");
  });
});

describe("searchMovies", () => {
  it("matches every word, ignoring case and punctuation, in rank order", () => {
    expect(searchMovies(MOVIE_TITLES, "dark KNIGHT").map((t) => t.id)).toEqual(["m1", "m3"]);
    expect(searchMovies(MOVIE_TITLES, "godfather 1972").map((t) => t.id)).toEqual(["m2"]);
    expect(searchMovies(MOVIE_TITLES, "  ")).toEqual([]);
  });
});

describe("movieShareText", () => {
  it("scores out of 5 with a square per still", () => {
    const text = movieShareText(4, { guesses: [null, "m2", "m1"], result: "won" }, "m1", "https://x");
    expect(text).toBe("Movie a Day #4 🎬 3/5\n⬛🟥🟩⬜⬜\nhttps://x");
    expect(movieShareText(4, { guesses: ["a", "b", "c", "d", "e"], result: "lost" }, "m1", "u")).toContain("X/5");
  });
});

describe("formatMoney", () => {
  it("rounds to billions, millions or thousands", () => {
    expect([formatMoney(1_551_535_127), formatMoney(2e9), formatMoney(420_400_000), formatMoney(95_000)]).toEqual([
      "$1.6B",
      "$2B",
      "$420M",
      "$95K",
    ]);
  });
});
