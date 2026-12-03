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
