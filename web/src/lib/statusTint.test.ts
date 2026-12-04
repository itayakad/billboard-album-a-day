import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useStatusTint } from "./statusTint";

describe("useStatusTint", () => {
  it("sets the page background and theme-color, and follows changes", () => {
    const { rerender } = renderHook(({ c }) => useStatusTint(c), { initialProps: { c: "rgb(120, 20, 30)" } });
    expect(document.documentElement.style.backgroundColor).toBe("rgb(120, 20, 30)");
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
    expect(meta.content).toBe("rgb(120, 20, 30)");
    rerender({ c: "#111214" });
    const next = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
    expect(next).not.toBe(meta); // a fresh tag, so iOS re-reads it
    expect(next.content).toBe("#111214");
    expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);
  });
});
