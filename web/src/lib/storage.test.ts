import { describe, expect, it } from "vitest";
import { emptyState, importJson, load, save } from "./storage";

const KEY = "albumADay.v2";

describe("storage", () => {
  it("returns an empty state for missing, corrupt or old-version data", () => {
    expect(load()).toEqual(emptyState());
    localStorage.setItem(KEY, "{nope");
    expect(load()).toEqual(emptyState());
    localStorage.setItem(KEY, JSON.stringify({ version: 1, days: {} }));
    expect(load()).toEqual(emptyState());
  });

  it("round-trips state", () => {
    const s = {
      version: 2 as const,
      provider: "apple" as const,
      unit: "C" as const,
      days: { "2026-12-02": { albumId: "a1", heat: 70 } },
    };
    save(s);
    expect(load()).toEqual(s);
  });

  it("migrates 1-5 star ratings to heat without overwriting existing heat", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 2,
        days: {
          d1: { albumId: "a", stars: 1 },
          d2: { albumId: "b", stars: 5 },
          d3: { albumId: "c", stars: 2, heat: 90 },
        },
      }),
    );
    const days = load().days as Record<string, { heat?: number; stars?: number }>;
    expect(days.d1).toEqual({ albumId: "a", heat: 0 });
    expect(days.d2).toEqual({ albumId: "b", heat: 100 });
    expect(days.d3).toEqual({ albumId: "c", heat: 90 });
  });

  it("imports only valid backup files", async () => {
    const ok = new File([JSON.stringify({ version: 2, days: {} })], "b.json");
    await expect(importJson(ok)).resolves.toEqual({ version: 2, days: {} });
    const bad = new File([JSON.stringify({ hello: 1 })], "b.json");
    await expect(importJson(bad)).rejects.toThrow("Not an Album a Day backup file");
  });
});
