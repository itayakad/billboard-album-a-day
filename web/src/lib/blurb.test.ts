import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { routes } from "../test/fixtures";
import { useBlurb } from "./blurb";

describe("useBlurb", () => {
  it("loads the blurb for the date when the album matches", async () => {
    routes["blurbs/2026-12-02.json"] = { date: "2026-12-02", albumId: "a1", blurb: "Hello.", source: "https://w" };
    const { result } = renderHook(() => useBlurb("2026-12-02", "a1"));
    await waitFor(() => expect(result.current?.blurb).toBe("Hello."));
  });

  it("ignores a blurb written for a different album", async () => {
    routes["blurbs/2026-12-02.json"] = { date: "2026-12-02", albumId: "other", blurb: "Wrong." };
    const { result } = renderHook(() => useBlurb("2026-12-02", "a1"));
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current).toBeNull();
  });

  it("is null when there's no blurb file", async () => {
    const { result } = renderHook(() => useBlurb("2030-01-01", "a1"));
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current).toBeNull();
  });
});
