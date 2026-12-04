import { describe, expect, it } from "vitest";
import { dataUrl } from "./data";

describe("dataUrl", () => {
  it("adds the build id so each deploy fetches fresh data", () => {
    expect(dataUrl("albums.json", "abc123")).toBe("./albums.json?v=abc123");
    expect(dataUrl("albums.json", "abc123")).not.toBe(dataUrl("albums.json", "def456"));
  });
});
