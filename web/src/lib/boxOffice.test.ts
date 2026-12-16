// Tests for the build-item Edge Function's movie chart run (supabase/functions/_shared/boxoffice.ts). The cases
// and expected runs are the same as tests/test_movie_chart_history.py, so both versions give the same output.
import { describe, expect, it } from "vitest";
import { movieRun } from "../../../supabase/functions/_shared/boxoffice";

describe("build-item movie chart run", () => {
  it("starts at the first top-50 weekend and fills missing ones (same as the Python script)", () => {
    expect(
      movieRun([
        { week: "2019-04-26", rank: 70 },
        { week: "2019-05-03", rank: 12 },
        { week: "2019-05-24", rank: 30 },
      ]),
    ).toEqual({ from: "2019-05-03", to: "2019-05-24", points: [12, null, null, 30], weeks: [0, null, null, 3] });
  });

  it("puts a gap where the film fell below #50", () => {
    const weeks = [
      { week: "2019-04-26", rank: 1 },
      { week: "2019-05-03", rank: 60 },
      { week: "2019-05-10", rank: 40 },
      { week: "2019-05-17", rank: 70 },
    ];
    expect(movieRun(weeks)).toEqual({
      from: "2019-04-26",
      to: "2019-05-10",
      points: [1, null, 40],
      weeks: [0, null, 2],
    });
  });

  it("has no run without a top-50 weekend, and doesn't care about row order", () => {
    expect(movieRun([{ week: "2019-04-26", rank: 80 }])).toBeNull();
    expect(movieRun([])).toBeNull();
    expect(
      movieRun([
        { week: "2019-05-03", rank: 2 },
        { week: "2019-04-26", rank: 1 },
      ])?.points,
    ).toEqual([1, 2]);
  });

  it("steps across the clock change (Friday to Friday stays 7 days)", () => {
    const r = movieRun([
      { week: "2019-03-01", rank: 1 },
      { week: "2019-04-19", rank: 2 },
      { week: "2019-06-07", rank: 2 },
      { week: "2019-07-26", rank: 2 },
      { week: "2019-09-13", rank: 2 },
      { week: "2019-11-01", rank: 3 },
      { week: "2019-11-08", rank: 4 },
    ]);
    expect(r?.points.length).toBe(37);
    expect(r?.points.at(-1)).toBe(4);
  });
  it("ends before a later re-release (same cases as the Python script)", () => {
    expect(
      movieRun([
        { week: "1993-09-24", rank: 14 },
        { week: "1993-10-01", rank: 12 },
        { week: "1993-10-08", rank: 17 },
        { week: "2024-12-27", rank: 42 },
      ]),
    ).toEqual({ from: "1993-09-24", to: "1993-10-08", points: [14, 12, 17], weeks: [0, 1, 2] });
    const r = movieRun([
      { week: "2000-01-07", rank: 5 },
      { week: "2000-03-03", rank: 40 },
    ]);
    expect(r?.to).toBe("2000-03-03");
    expect(r?.points).toHaveLength(9);
  });
});
