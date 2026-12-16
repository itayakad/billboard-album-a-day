import { describe, expect, it } from "vitest";
import { best, nearest, pathOf, runs, weekStart, weekendStart } from "./sparkline";

describe("sparkline", () => {
  it("maps rank 1 to the top and 200 to the bottom, across the width", () => {
    const [r] = runs([1, 200], 100, 50);
    expect(r).toEqual([
      { x: 0, y: 0, rank: 1 },
      { x: 100, y: 50, rank: 200 },
    ]);
    expect(pathOf(r)).toBe("M0.0,0.0L100.0,50.0");
  });

  it("splits the line where the album was off the chart", () => {
    expect(runs([5, null, null, 7, 8], 40, 10).map((r) => r.length)).toEqual([1, 2]);
    expect(runs([null], 10, 10)).toEqual([]);
    expect(runs([3], 10, 10)[0][0].x).toBe(5);
  });

  it("finds the first best position", () => {
    expect(best([9, 2, null, 2, 4])).toEqual({ rank: 2, index: 1 });
    expect(best([null])).toBeNull();
  });

  it("finds the point nearest a tap, skipping gaps", () => {
    expect(nearest([5, 6, null, 8, 9], 0)).toBe(0);
    expect(nearest([5, 6, null, 8, 9], 0.5)).toBe(1); // middle is a gap: the earlier neighbor
    expect(nearest([5, 6, null, 8, 9], 1)).toBe(4);
    expect(nearest([null], 0.5)).toBe(-1);
  });

  it("dates a chart week by its first day", () => {
    expect(weekStart("1981-09-12", 0)).toBe("1981-09-06");
    expect(weekStart("1981-09-12", 2)).toBe("1981-09-20");
  });

  it("scales to a smaller chart and dates movie weekends by Friday", () => {
    expect(runs([1, 50], 100, 50, 50)[0][1].y).toBe(50);
    expect(weekendStart("2019-04-26", 0)).toBe("2019-04-26");
    expect(weekendStart("2019-04-26", 18)).toBe("2019-08-30");
  });
});
