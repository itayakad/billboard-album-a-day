/**
 * Sets --app-h to the visible height of the page, so the no-scroll Today screen fits exactly.
 *
 * The Home Screen app uses an opaque status bar ("black", in index.html). With a translucent one,
 * iOS 26+ reports a viewport shorter than the screen and stops drawing at that edge (WebKit bugs
 * 301108 / 301994), which cut off the bottom. With an opaque bar the page starts below the status
 * bar and innerHeight is the real visible height, so no screen-size workaround is needed.
 */
export function visibleHeight(
  win: Pick<Window, "innerHeight" | "visualViewport" | "screen"> = window,
  fullScreen = false,
): number {
  const h = Math.round(win.visualViewport?.height ?? win.innerHeight);
  // Translucent status bar (preview.html): the page runs under the status bar to the bottom of the screen,
  // but iOS 26 can report a shorter viewport (WebKit 301108 / 301994). Use the screen height in portrait.
  if (fullScreen && win.screen && win.screen.height > win.screen.width) return Math.max(h, win.screen.height);
  return h;
}

/** True when the page asks for the translucent status bar (preview.html), so it draws under the clock. */
export function isTranslucent(doc: Pick<Document, "querySelector"> = document): boolean {
  const m = doc.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  return m?.getAttribute("content") === "black-translucent";
}

export function trackAppHeight(root: HTMLElement = document.documentElement): () => void {
  const full = root.classList.contains("standalone") && root.classList.contains("translucent");
  const update = () => root.style.setProperty("--app-h", `${visibleHeight(window, full)}px`);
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
