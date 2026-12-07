/**
 * Sets --app-h to the visible height of the page, so the no-scroll Today screen fits exactly.
 *
 * The Home Screen app uses a translucent status bar ("black-translucent" in index.html, with a web
 * manifest): the page draws under the clock, so backgrounds, overlays and the menu scrim cover that area.
 * iOS 26 can report a viewport shorter than the screen in that mode (WebKit 301108 / 301994), so in
 * portrait the Home Screen app uses the screen height (see visibleHeight).
 */
export function visibleHeight(
  win: Pick<Window, "innerHeight" | "visualViewport" | "screen"> = window,
  fullScreen = false,
): number {
  const h = Math.round(win.visualViewport?.height ?? win.innerHeight);
  // Translucent status bar: the page runs under the status bar to the bottom of the screen,
  // but iOS 26 can report a shorter viewport (WebKit 301108 / 301994). Use the screen height in portrait.
  if (fullScreen && win.screen && win.screen.height > win.screen.width) return Math.max(h, win.screen.height);
  return h;
}

/** True when the page asks for the translucent status bar, so it draws under the clock. */
export function isTranslucent(doc: Pick<Document, "querySelector"> = document): boolean {
  const m = doc.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  return m?.getAttribute("content") === "black-translucent";
}

export function trackAppHeight(root: HTMLElement = document.documentElement): () => void {
  const full = root.classList.contains("standalone") && root.classList.contains("translucent");
  const update = () => {
    const h = visibleHeight(window, full);
    root.style.setProperty("--app-h", `${h}px`);
    // how far the screen goes past the (too short) viewport iOS reports; fixed layers extend by this much
    root.style.setProperty("--vh-gap", `${Math.max(0, h - visibleHeight(window))}px`);
  };
  const later = () => setTimeout(update, 300);
  update();
  addEventListener("resize", update);
  addEventListener("orientationchange", later);
  return () => {
    removeEventListener("resize", update);
    removeEventListener("orientationchange", later);
  };
}

/**
 * True when running as a Home Screen app. iOS Home Screen apps
 * set the non-standard navigator.standalone, and may not match the display-mode media query.
 */
export function isStandalone(
  nav: { standalone?: boolean } = navigator as { standalone?: boolean },
  mq: (q: string) => { matches: boolean } = (q) => matchMedia(q),
): boolean {
  return nav.standalone === true || mq("(display-mode: standalone)").matches;
}

/** Adds the "standalone" class to <html> in Home Screen mode, for CSS that only applies there. */
export function markStandalone(
  root: HTMLElement = document.documentElement,
  standalone = isStandalone(),
  translucent = isTranslucent(),
) {
  root.classList.toggle("standalone", standalone);
  root.classList.toggle("translucent", translucent);
}
