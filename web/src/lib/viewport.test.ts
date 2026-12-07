import { describe, expect, it } from "vitest";
import { isStandalone, isTranslucent, markStandalone, trackAppHeight, visibleHeight } from "./viewport";

describe("viewport", () => {
  it("prefers the visual viewport height, else innerHeight", () => {
    expect(visibleHeight({ innerHeight: 800, visualViewport: { height: 760.4 } } as never)).toBe(760);
    expect(visibleHeight({ innerHeight: 812, visualViewport: null } as never)).toBe(812);
  });

  it("uses the screen height only for the translucent Home Screen app in portrait", () => {
    const win = (w: number, h: number) =>
      ({ innerHeight: 785, visualViewport: null, screen: { width: w, height: h } }) as never;
    expect(visibleHeight(win(390, 844), true)).toBe(844);
    expect(visibleHeight(win(390, 844), false)).toBe(785);
    expect(visibleHeight(win(844, 390), true)).toBe(785); // landscape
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

  it("index.html keeps the opaque status bar; preview.html tries the translucent one", async () => {
    const html = (await import("../../index.html?raw")).default;
    const preview = (await import("../../preview.html?raw")).default;
    expect(html).toContain('name="apple-mobile-web-app-status-bar-style" content="black"');
    expect(preview).toContain('name="apple-mobile-web-app-status-bar-style" content="black-translucent"');
  });

  it("links a manifest and icons for the Home Screen", async () => {
    const html = (await import("../../index.html?raw")).default;
    const preview = (await import("../../preview.html?raw")).default;
    expect(html).toContain('rel="manifest" href="./manifest.webmanifest"');
    expect(preview).toContain('rel="manifest" href="./manifest-preview.webmanifest"');
    for (const page of [html, preview]) expect(page).toContain('rel="apple-touch-icon"');
    const manifest = JSON.parse((await import("../../public/manifest.webmanifest?raw")).default);
    expect(manifest).toMatchObject({ display: "standalone", start_url: "./", scope: "./" });
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(["192x192", "512x512", "512x512"]);
  });

  it("reads the status bar style", () => {
    const doc = (content: string | null) =>
      ({ querySelector: () => (content ? { getAttribute: () => content } : null) }) as never;
    expect(isTranslucent(doc("black-translucent"))).toBe(true);
    expect(isTranslucent(doc("black"))).toBe(false);
    expect(isTranslucent(doc(null))).toBe(false);
  });

  it("detects Home Screen mode from navigator.standalone or display-mode", () => {
    const no = () => ({ matches: false });
    const yes = () => ({ matches: true });
    expect(isStandalone({ standalone: true }, no)).toBe(true); // iOS without a manifest
    expect(isStandalone({}, yes)).toBe(true); // manifest-based installs
    expect(isStandalone({ standalone: false }, no)).toBe(false); // Safari tab
  });

  it("toggles the standalone class", () => {
    const el = document.createElement("html");
    markStandalone(el, true, true);
    expect(el).toHaveClass("standalone", "translucent");
    markStandalone(el, false, false);
    expect(el).not.toHaveClass("standalone");
    expect(el).not.toHaveClass("translucent");
  });
});
