import { describe, expect, it } from "vitest";
import { album } from "../test/fixtures";
import { genreDistance, historyIds, pickShuffle } from "./shuffle";

describe("shuffle", () => {
  it("measures genre distance on the spectrum", () => {
    expect(genreDistance("Rock", "Hard Rock")).toBe(2);
    expect(genreDistance("Rock", "Alternative")).toBe(1);
    expect(genreDistance("Rock", "Southern Rock")).toBe(0);
    expect(genreDistance("Country", "Hip-Hop/Rap")).toBe(8);
    expect(genreDistance("Jazz", "Jazz")).toBe(0);
    expect(genreDistance("Jazz", "Soundtrack")).toBe(Infinity);
    expect(genreDistance("Jazz", "Pop")).toBe(Infinity);
    expect(genreDistance(null, "Pop")).toBe(Infinity);
  });

  const day = album({ id: "d", genre: "Country" });
  const list = [
    day,
    album({ id: "near", genre: "Singer/Songwriter" }),
    album({ id: "far1", genre: "Hip-Hop/Rap" }),
    album({ id: "far2", genre: "Jazz" }),
    album({ id: "same", genre: "Country pop" }),
  ];

  it("picks a far-off genre, never the day's album or skipped ones", () => {
    expect(pickShuffle(list, day, new Set(), () => 0)!.id).toBe("far1");
    expect(pickShuffle(list, day, new Set(), () => 0.99)!.id).toBe("far2");
    expect(pickShuffle(list, day, new Set(["far1"]), () => 0)!.id).toBe("far2");
  });

  it("falls back to a neighboring genre, then gives up", () => {
    expect(pickShuffle(list, day, new Set(["far1", "far2"]), () => 0)!.id).toBe("near");
    expect(pickShuffle(list, day, new Set(["far1", "far2", "near"]))).toBeNull();
  });

  it("collects the user's history", () => {
    const ids = historyIds({ version: 2, days: { x: { albumId: "a" } }, albumRatings: { b: { heat: 1, date: "x" } } });
    expect([...ids].sort()).toEqual(["a", "b"]);
  });
});
