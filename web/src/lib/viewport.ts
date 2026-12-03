/**
 * Sets --app-h to the visible height of the page, so the no-scroll Today screen fits exactly.
 *
 * The Home Screen app uses an opaque status bar ("black", in index.html). With a translucent one,
 * iOS 26+ reports a viewport shorter than the screen and stops drawing at that edge (WebKit bugs
 * 301108 / 301994), which cut off the bottom. With an opaque bar the page starts below the status
 * bar and innerHeight is the real visible height, so no screen-size workaround is needed.
 */
export function visibleHeight(win: Pick<Window, "innerHeight" | "visualViewport"> = window): number {
  return Math.round(win.visualViewport?.height ?? win.innerHeight);
}

export function trackAppHeight(root: HTMLElement = document.documentElement): () => void {
  const update = () => root.style.setProperty("--app-h", `${visibleHeight()}px`);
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
 * True when running as a Home Screen app. iOS Home Screen apps without a web manifest (like this one)
 * set the non-standard navigator.standalone, and may not match the display-mode media query.
 */
export function isStandalone(
  nav: { standalone?: boolean } = navigator as { standalone?: boolean },
  mq: (q: string) => { matches: boolean } = (q) => matchMedia(q),
): boolean {
  return nav.standalone === true || mq("(display-mode: standalone)").matches;
}

/** Adds the "standalone" class to <html> in Home Screen mode, for CSS that only applies there. */
export function markStandalone(root: HTMLElement = document.documentElement, standalone = isStandalone()) {
  root.classList.toggle("standalone", standalone);
}
