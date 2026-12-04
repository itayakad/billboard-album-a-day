import { describe, expect, it } from "vitest";
import { cardStyle } from "./coverflow";

describe("cardStyle", () => {
  it("keeps the center card flat and full size", () => {
    expect(cardStyle(0)).toMatchObject({ shift: 0, scale: 1, z: 100, hidden: false });
    expect(Math.abs(cardStyle(0).rotate)).toBe(0);
  });

  it("tucks neighbors in, turns them toward the center and puts them behind", () => {
    const right = cardStyle(1);
    expect(right.shift).toBeCloseTo(-0.38); // 0.62 of a card from center instead of a full card
    expect(right.rotate).toBe(-55);
    expect(right.z).toBeLessThan(100);
    expect(cardStyle(-1).rotate).toBe(55);
    expect(cardStyle(3).shift).toBeCloseTo(0.62 + 2 * 0.09 - 3);
    expect(cardStyle(7).hidden).toBe(true);
  });
});
