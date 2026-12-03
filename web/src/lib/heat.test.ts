import { describe, expect, it } from "vitest";
import { HEAT_GRADIENT, TIERS, heatColor, tierFor } from "./heat";

describe("heat", () => {
  it("picks the tier by its lower bound", () => {
    expect(tierFor(0).emoji).toBe("🥶");
    expect(tierFor(19).emoji).toBe("🥶");
    expect(tierFor(20).emoji).toBe("❄️");
    expect(tierFor(60).emoji).toBe("☀️");
    expect(tierFor(94).emoji).toBe("🔥");
    expect(tierFor(100).emoji).toBe("🌋");
  });

  it("tiers are sorted and start at 0", () => {
    expect(TIERS[0].min).toBe(0);
    expect(TIERS.map((t) => t.min)).toEqual([...TIERS.map((t) => t.min)].sort((a, b) => a - b));
  });

  it("interpolates colors from blue to red and clamps", () => {
    expect(heatColor(0)).toBe("rgb(64,156,255)");
    expect(heatColor(100)).toBe("rgb(255,45,45)");
    expect(heatColor(-10)).toBe(heatColor(0));
    expect(heatColor(500)).toBe(heatColor(100));
    expect(HEAT_GRADIENT).toMatch(/^linear-gradient\(90deg, rgb/);
  });
});
