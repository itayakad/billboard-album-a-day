import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOAD_TIMEOUT_MS, LOADER_DELAY_MS, pendingImages, usePageLoad, waitForImages } from "./pageLoad";

/** An <img> whose `complete` we control (jsdom never loads images). */
function img(opts: { complete?: boolean; lazy?: boolean; src?: string } = {}) {
  const el = document.createElement("img");
  if (opts.src !== "") el.setAttribute("src", opts.src ?? "https://x/a.jpg");
  if (opts.lazy) el.loading = "lazy";
  Object.defineProperty(el, "complete", { value: opts.complete ?? false, configurable: true });
  return el;
}

describe("pendingImages", () => {
  it("lists only eager, unloaded images with a src", () => {
    const root = document.createElement("div");
    const waiting = img();
    root.append(waiting, img({ complete: true }), img({ lazy: true }), img({ src: "" }));
    expect(pendingImages(root)).toEqual([waiting]);
  });
});

describe("waitForImages", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("resolves at once with nothing to wait for", async () => {
    await expect(waitForImages([])).resolves.toBeUndefined();
  });

  it("resolves when every image loads or fails", async () => {
    const a = img();
    const b = img();
    const done = vi.fn();
    void waitForImages([a, b]).then(done);
    a.dispatchEvent(new Event("load"));
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    b.dispatchEvent(new Event("error"));
    await vi.waitFor(() => expect(done).toHaveBeenCalled());
  });

  it("gives up after the timeout", async () => {
    const done = vi.fn();
    void waitForImages([img()]).then(done);
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS);
    expect(done).toHaveBeenCalled();
  });
});

describe("usePageLoad", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("does nothing when the images are already in", () => {
    const root = document.createElement("main");
    const ref = { current: root };
    root.append(img({ complete: true }));
    const { result } = renderHook(() => usePageLoad(ref, "a"));
    expect(result.current).toEqual({ hidden: false, spinner: false });
  });

  it("hides at once, shows the loader after a delay, and reveals when the cover loads", async () => {
    const root = document.createElement("main");
    const ref = { current: root };
    const cover = img();
    root.append(cover);
    const { result } = renderHook(() => usePageLoad(ref, "a"));
    expect(result.current).toEqual({ hidden: true, spinner: false });
    act(() => vi.advanceTimersByTime(LOADER_DELAY_MS));
    expect(result.current).toEqual({ hidden: true, spinner: true });
    await act(async () => {
      cover.dispatchEvent(new Event("load"));
      await Promise.resolve();
    });
    expect(result.current).toEqual({ hidden: false, spinner: false });
  });

  it("never shows the loader for a fast image", async () => {
    const root = document.createElement("main");
    const ref = { current: root };
    const cover = img();
    root.append(cover);
    const { result } = renderHook(() => usePageLoad(ref, "a"));
    await act(async () => {
      cover.dispatchEvent(new Event("load"));
      await Promise.resolve();
    });
    act(() => vi.advanceTimersByTime(LOADER_DELAY_MS * 2));
    expect(result.current).toEqual({ hidden: false, spinner: false });
  });

  it("checks again when the screen changes", () => {
    const root = document.createElement("main");
    const ref = { current: root };
    const { result, rerender } = renderHook(({ k }) => usePageLoad(ref, k), {
      initialProps: { k: "a" },
    });
    expect(result.current.hidden).toBe(false);
    root.append(img());
    rerender({ k: "b" });
    expect(result.current.hidden).toBe(true);
  });
});
