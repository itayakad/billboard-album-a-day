import { afterEach, describe, expect, it } from "vitest";
import { album } from "../test/fixtures";
import { jsonp, previewUrl } from "./preview";

/** Answer the next JSONP request by calling its callback, like Deezer's script would. */
function answerJsonp(data: unknown) {
  const s = document.head.querySelector<HTMLScriptElement>("script[src*='callback=']")!;
  const cb = new URL(s.src).searchParams.get("callback")!;
  (window as unknown as Record<string, (d: unknown) => void>)[cb](data);
  return s.src;
}

describe("preview", () => {
  afterEach(() => document.head.querySelectorAll("script").forEach((s) => s.remove()));

  it("uses the stored iTunes URL", async () => {
    const a = album({ preview: { source: "itunes", track: "t", url: "https://clip" } });
    expect(await previewUrl(a)).toBe("https://clip");
    expect(await previewUrl(album())).toBeNull();
  });

  it("asks Deezer for a fresh URL by track id", async () => {
    const p = previewUrl(album({ preview: { source: "deezer", track: "t", deezerId: "42" } }));
    await Promise.resolve();
    const src = answerJsonp({ preview: "https://fresh" });
    expect(src).toContain("api.deezer.com/track/42?output=jsonp&callback=");
    expect(await p).toBe("https://fresh");
    expect(document.head.querySelector("script")).toBeNull();
  });

  it("rejects when the script fails to load", async () => {
    const p = jsonp("https://x/y");
    document.head.querySelector("script")!.dispatchEvent(new Event("error"));
    await expect(p).rejects.toThrow("load failed");
  });
});
