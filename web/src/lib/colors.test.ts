import { describe, expect, it } from "vitest";
import { tint } from "./colors";

const lightness = (hsl: string) => Number(hsl.match(/(\d+)%\)$/)![1]);

describe("tint", () => {
  it("keeps the hue but makes bright colors dark", () => {
    const red = tint("#e21b38");
    expect(red).toMatch(/^hsl\(35\d /);
    expect(lightness(red)).toBeLessThanOrEqual(32);
  });

  it("turns white into a dark grey and keeps black slightly visible", () => {
    expect(lightness(tint("#ffffff"))).toBe(32);
    expect(tint("#ffffff")).toMatch(/ 0% /);
    expect(lightness(tint("#000000"))).toBe(12);
  });

  it("respects a custom max lightness and rejects bad input", () => {
    expect(lightness(tint("#ffffff", 0.26))).toBe(26);
    expect(tint("red")).toBe("#111214");
  });
});
