import { describe, expect, it } from "vitest";
import { heatCurve, niceMax, tempTicks } from "./heatCurve";

describe("heatCurve", () => {
  it("peaks where most ratings are", () => {
    const curve = heatCurve([70, 72, 75, 74, 20]);
    const top = curve.reduce((a, b) => (b.albums > a.albums ? b : a));
    expect(top.heat).toBeGreaterThanOrEqual(70);
    expect(top.heat).toBeLessThanOrEqual(75);
    expect(curve.find((p) => p.heat === 20)!.albums).toBeLessThan(top.albums);
  });

  it("covers 0-100 and its area adds up to the number of ratings (in 10° windows)", () => {
    const curve = heatCurve([30, 50, 50, 90]);
    expect(curve[0].heat).toBe(0);
    expect(curve[curve.length - 1].heat).toBe(100);
    const area = curve.reduce((s, p) => s + p.albums / 10, 0); // step 1, height per 10°
    expect(area).toBeCloseTo(4, 0);
  });

  it("is flat zero with no ratings", () => {
    expect(heatCurve([]).every((p) => p.albums === 0)).toBe(true);
  });
});

describe("tempTicks", () => {
  it("places round temperatures in °F and °C", () => {
    expect(tempTicks("F")[0]).toEqual({ heat: 5, label: "20°" });
    expect(tempTicks("C")[0].label).toBe("0°");
    expect(tempTicks("C")[0].heat).toBeCloseTo(16.67, 1);
  });
});

describe("niceMax", () => {
  it("rounds the peak up to a readable axis top", () => {
    expect(niceMax(0.4)).toBe(1);
    expect(niceMax(2.6)).toBe(3);
    expect(niceMax(11)).toBe(15);
  });
});
