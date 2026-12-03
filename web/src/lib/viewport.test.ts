import { describe, expect, it } from "vitest";
import { trackAppHeight, visibleHeight } from "./viewport";

describe("viewport", () => {
  it("prefers the visual viewport height, else innerHeight", () => {
    expect(visibleHeight({ innerHeight: 800, visualViewport: { height: 760.4 } as VisualViewport })).toBe(760);
    expect(visibleHeight({ innerHeight: 812, visualViewport: null })).toBe(812);
  });

  it("sets --app-h and updates it on resize", () => {
    const el = document.createElement("div");
    const stop = trackAppHeight(el);
    expect(el.style.getPropertyValue("--app-h")).toBe(`${visibleHeight()}px`);
    Object.defineProperty(window, "innerHeight", { value: 700, configurable: true });
    window.dispatchEvent(new Event("resize"));
    expect(el.style.getPropertyValue("--app-h")).toBe(`${visibleHeight()}px`);
    stop();
  });

  it("never uses the full screen height (index.html uses an opaque status bar)", async () => {
    const html = await import("../../index.html?raw");
    expect(html.default).toContain('name="apple-mobile-web-app-status-bar-style" content="black"');
  });
});
