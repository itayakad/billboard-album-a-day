import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isSplashShowing, markReady, resetReady, SPLASH_FADE_MS, SPLASH_MIN_MS, wavePath } from "../lib/splash";
import Splash from "./Splash";

describe("wavePath", () => {
  it("spans the full width and stays inside the height", () => {
    const d = wavePath(300, 140);
    const pts = d
      .slice(1)
      .split("L")
      .map((p) => p.split(",").map(Number));
    expect(pts[0][0]).toBe(0);
    expect(pts.at(-1)![0]).toBe(300);
    for (const [, y] of pts) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(140);
    }
  });

  it("is flat at the ends and tallest near the middle", () => {
    const ys = wavePath(300, 140)
      .slice(1)
      .split("L")
      .map((p) => Math.abs(Number(p.split(",")[1]) - 70));
    const peak = ys.indexOf(Math.max(...ys)) / (ys.length - 1);
    expect(ys[0]).toBeLessThan(5);
    expect(peak).toBeGreaterThan(0.35);
    expect(peak).toBeLessThan(0.7);
  });
});

describe("Splash", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetReady();
  });
  afterEach(() => vi.useRealTimers());

  it("stays up for the minimum time even when ready", () => {
    render(<Splash ready />);
    act(() => vi.advanceTimersByTime(SPLASH_MIN_MS - 100));
    expect(screen.getByRole("status")).not.toHaveClass("leaving");
  });

  it("fades out then unmounts after the minimum time", () => {
    render(<Splash ready />);
    act(() => vi.advanceTimersByTime(SPLASH_MIN_MS));
    expect(screen.getByRole("status")).toHaveClass("leaving");
    expect(isSplashShowing()).toBe(false);
    act(() => vi.advanceTimersByTime(SPLASH_FADE_MS));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("waits for ready past the minimum time", () => {
    const { rerender } = render(<Splash ready={false} />);
    act(() => vi.advanceTimersByTime(SPLASH_MIN_MS * 3));
    expect(screen.getByRole("status")).not.toHaveClass("leaving");
    rerender(<Splash ready />);
    expect(screen.getByRole("status")).toHaveClass("leaving");
  });

  it("leaves when App marks itself ready", () => {
    render(<Splash />);
    act(() => vi.advanceTimersByTime(SPLASH_MIN_MS));
    expect(screen.getByRole("status")).not.toHaveClass("leaving");
    act(() => markReady());
    expect(screen.getByRole("status")).toHaveClass("leaving");
  });

  it("shows the name", () => {
    render(<Splash ready={false} />);
    expect(screen.getByText("Heatwave")).toBeInTheDocument();
  });
});
