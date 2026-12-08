import { beforeEach, describe, expect, it, vi } from "vitest";
import { isSplashShowing, splashLeaving, isReady, markReady, onReady, resetReady } from "./splash";

describe("splash ready signal", () => {
  beforeEach(() => resetReady());

  it("starts not ready and flips once marked", () => {
    expect(isReady()).toBe(false);
    markReady();
    expect(isReady()).toBe(true);
  });

  it("notifies listeners once, and not after unsubscribe", () => {
    const a = vi.fn();
    const b = vi.fn();
    onReady(a);
    const off = onReady(b);
    off();
    markReady();
    markReady();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });

  it("reports the splash as showing until it starts leaving, and notifies", () => {
    const l = vi.fn();
    onReady(l);
    expect(isSplashShowing()).toBe(true);
    splashLeaving();
    expect(isSplashShowing()).toBe(false);
    expect(l).toHaveBeenCalledTimes(1);
  });
});
