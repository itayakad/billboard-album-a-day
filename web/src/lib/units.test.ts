import { describe, expect, it, vi } from "vitest";
import { defaultUnit, formatTemp } from "./units";

describe("units", () => {
  it("maps heat 0-100 to 15-115°F in whole degrees", () => {
    expect(formatTemp(0, "F")).toBe("15°F");
    expect(formatTemp(60, "F")).toBe("75°F");
    expect(formatTemp(100, "F")).toBe("115°F");
  });

  it("maps heat 0-100 to -10-50°C in whole degrees", () => {
    expect(formatTemp(0, "C")).toBe("-10°C");
    expect(formatTemp(25, "C")).toBe("5°C");
    expect(formatTemp(60, "C")).toBe("26°C");
    expect(formatTemp(100, "C")).toBe("50°C");
  });

  it("clamps out-of-range heat", () => {
    expect(formatTemp(-5, "F")).toBe("15°F");
    expect(formatTemp(150, "C")).toBe("50°C");
  });

  it("defaults to °F only in Fahrenheit regions", () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
    expect(defaultUnit()).toBe("F");
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-GB");
    expect(defaultUnit()).toBe("C");
    vi.spyOn(navigator, "language", "get").mockReturnValue("fr");
    expect(defaultUnit()).toBe("C");
  });
});
