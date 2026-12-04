import { describe, expect, it } from "vitest";
import { cardStyle } from "./coverflow";

const pos = (d: number) => cardStyle(d).shift + d; // where the card ends up, in card widths from center

describe("cardStyle", () => {
  it("keeps the center card flat and full size", () => {
    expect(cardStyle(0)).toMatchObject({ shift: 0, scale: 1, z: 100, hidden: false });
    expect(Math.abs(cardStyle(0).rotate)).toBe(0);
  });

  it("shows two cards on each side, turned toward the center and stacked behind", () => {
    expect(pos(1)).toBeCloseTo(0.45);
    expect(pos(2)).toBeCloseTo(0.75);
    expect(pos(-2)).toBeCloseTo(-0.75);
    expect(cardStyle(1).rotate).toBe(-48);
    expect(cardStyle(-1).rotate).toBe(48);
    expect(cardStyle(2).scale).toBeLessThan(cardStyle(1).scale);
    expect(cardStyle(2).z).toBeLessThan(cardStyle(1).z);
    expect(cardStyle(2).hidden).toBe(false);
    expect(cardStyle(5).hidden).toBe(true);
  });

  it("moves smoothly between positions", () => {
    expect(pos(1.5)).toBeGreaterThan(pos(1));
    expect(pos(1.5)).toBeLessThan(pos(2));
  });
});
