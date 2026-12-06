import { describe, expect, it } from "vitest";
import { formatRuntime } from "./runtime";

describe("formatRuntime", () => {
  it("shows minutes, then hours and minutes", () => {
    expect(formatRuntime(42 * 60 + 20)).toBe("42 min");
    expect(formatRuntime(59 * 60 + 40)).toBe("1 hr");
    expect(formatRuntime(72 * 60 + 13)).toBe("1 hr 12 min");
    expect(formatRuntime(134 * 60)).toBe("2 hrs 14 min");
    expect(formatRuntime(120 * 60)).toBe("2 hrs");
  });
});
