import { describe, expect, it } from "vitest";
import { ALBUMS, album } from "../test/fixtures";
import { albumDay, discovered, rated, ratedMovies, searchCatalog, setRushmoreSlot } from "./collection";

const byId = new Map(ALBUMS.map((a) => [a.id, a]));

describe("discovered", () => {
  it("lists albums from days up to today, newest first, once each", () => {
    const state = {
      version: 2 as const,
      days: {
        "2026-12-02": { albumId: "a1", heat: 40 },
        "2026-12-03": { albumId: "a2", heat: 90 },
        "2026-12-04": { albumId: "a1" }, // same album again: counted once, latest day wins
        "2026-12-09": { albumId: "a3" }, // future: hidden
      },
    };
    const list = discovered(state, byId, "2026-12-04");
    expect(list.map((d) => [d.album.id, d.date])).toEqual([
      ["a1", "2026-12-04"],
      ["a2", "2026-12-03"],
    ]);
  });
});

describe("rated", () => {
  it("keeps only rated albums up to today, using each album's latest rating", () => {
    const state = {
      version: 2 as const,
      days: {
        "2026-12-01": { albumId: "a1", heat: 20 },
        "2026-12-02": { albumId: "a1", heat: 70 }, // latest rating wins
        "2026-12-03": { albumId: "a2" }, // not rated: left out
        "2026-12-04": { albumId: "a1" }, // seen again unrated: keeps its rating from 12-02
        "2026-12-09": { albumId: "a3", heat: 90 }, // future
      },
    };
    expect(rated(state, byId, "2026-12-04").map((d) => [d.album.id, d.date, d.heat])).toEqual([
      ["a1", "2026-12-02", 70],
    ]);
  });
});

describe("rated with ratings from All Albums", () => {
  it("includes them, and the newest rating of an album wins", () => {
    const state = {
      version: 2 as const,
      days: { "2026-12-02": { albumId: "a1", heat: 20 } },
      albumRatings: {
        a3: { heat: 80, date: "2026-12-03" },
        a1: { heat: 60, date: "2026-12-04" }, // re-rated later from All Albums
        a2: { heat: 50, date: "2026-12-09" }, // future date: ignored
      },
    };
    expect(rated(state, byId, "2026-12-05").map((d) => [d.album.id, d.heat])).toEqual([
      ["a1", 60],
      ["a3", 80],
    ]);
  });
});

describe("albumDay", () => {
  it("finds the latest day an album was shown, preferring a rated one, never a future day", () => {
    const state = {
      version: 2 as const,
      days: {
        "2026-12-01": { albumId: "a1", heat: 20 },
        "2026-12-04": { albumId: "a1" },
        "2026-12-09": { albumId: "a2" },
      },
    };
    expect(albumDay(state, "a1", "2026-12-05")).toBe("2026-12-01");
    expect(albumDay({ version: 2, days: { "2026-12-04": { albumId: "a1" } } }, "a1", "2026-12-05")).toBe("2026-12-04");
    expect(albumDay(state, "a2", "2026-12-05")).toBeNull();
  });
});

describe("searchCatalog", () => {
  const all = [...ALBUMS, album({ id: "a4", rank: 1, title: "Beyoncé", performer: "Beyoncé", genre: "R&B/Soul" })];

  it("matches every word across title, artist, genre and year, ignoring accents and case", () => {
    expect(searchCatalog(all, "beyonce").map((a) => a.id)).toEqual(["a4"]);
    expect(searchCatalog(all, "no doubt 1995").map((a) => a.id)).toEqual(["a3"]);
    expect(searchCatalog(all, "rock").map((a) => a.id)).toEqual(["a2", "a3", "a1"]);
  });

  it("returns everything sorted by model rank for an empty query, or by another key", () => {
    expect(searchCatalog(all, "").map((a) => a.rank)).toEqual([1, 10, 99, 546]);
    expect(searchCatalog(all, "", "title")[0].title).toBe("Beyoncé");
    expect(searchCatalog(all, "", "year")[0].releaseYear).toBe("1981");
  });
});

describe("setRushmoreSlot", () => {
  it("fills a slot and moves an album that was already placed elsewhere", () => {
    expect(setRushmoreSlot(undefined, 2, "a1")).toEqual([null, null, "a1", null]);
    expect(setRushmoreSlot(["a1", "a2", null, null], 3, "a1")).toEqual([null, "a2", null, "a1"]);
    expect(setRushmoreSlot(["a1", "a2", null, null], 1, null)).toEqual(["a1", null, null, null]);
  });
});

describe("setRushmoreSlot for movies (two spots)", () => {
  it("keeps two slots and moves a movie that is already placed", () => {
    expect(setRushmoreSlot(undefined, 1, "m1", 2)).toEqual([null, "m1"]);
    expect(setRushmoreSlot(["m1", "m2"], 1, "m1", 2)).toEqual([null, "m1"]);
  });
});

describe("ratedMovies", () => {
  it("lists rated movies up to today, newest first, skipping unknown ids", () => {
    const movies = new Map([
      ["m1", { id: "m1", title: "Jaws", year: 1975, poster: null }],
      ["m2", { id: "m2", title: "Alien", year: 1979, poster: null }],
    ]);
    const state = {
      version: 2 as const,
      days: {},
      movieRatings: {
        m1: { heat: 80, date: "2026-12-03" },
        m2: { heat: 60, date: "2026-12-04" },
        gone: { heat: 10, date: "2026-12-04" },
      },
    };
    expect(ratedMovies(state, movies, "2026-12-04").map((r) => [r.movie.id, r.heat])).toEqual([
      ["m2", 60],
      ["m1", 80],
    ]);
    expect(ratedMovies(state, movies, "2026-12-03").map((r) => r.movie.id)).toEqual(["m1"]);
  });
});
