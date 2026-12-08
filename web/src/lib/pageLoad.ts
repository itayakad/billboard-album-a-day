import { useLayoutEffect, useState, type RefObject } from "react";

/** Show the page loader only if images take longer than this (ms), so fast loads never flash it. */
export const LOADER_DELAY_MS = 150;
/** Never hold a page longer than this (ms), even if an image is stuck. */
export const LOAD_TIMEOUT_MS = 2500;

/** Images in `root` the page needs before it shows: eager ones not yet loaded. Lazy ones load on scroll. */
export function pendingImages(root: ParentNode): HTMLImageElement[] {
  return Array.from(root.querySelectorAll<HTMLImageElement>("img")).filter(
    (img) => img.loading !== "lazy" && img.getAttribute("src") && !img.complete,
  );
}

/** Resolves once every image has loaded or failed, or after `timeout` ms. */
export function waitForImages(imgs: HTMLImageElement[], timeout = LOAD_TIMEOUT_MS): Promise<void> {
  if (imgs.length === 0) return Promise.resolve();
  return new Promise((resolve) => {
    let left = imgs.length;
    const done = () => {
      clearTimeout(t);
      resolve();
    };
    const t = setTimeout(done, timeout);
    for (const img of imgs) {
      const one = () => {
        img.removeEventListener("load", one);
        img.removeEventListener("error", one);
        if (--left === 0) done();
      };
      img.addEventListener("load", one);
      img.addEventListener("error", one);
    }
  });
}

/**
 * Hides a screen until its images are in, whenever `screenKey` changes, so covers never pop in after the
 * rest. `hidden`: keep the content invisible; `spinner`: also show the page loader (only after LOADER_DELAY_MS).
 */
export function usePageLoad(ref: RefObject<HTMLElement | null>, screenKey: string) {
  const [state, setState] = useState({ hidden: false, spinner: false });
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const imgs = pendingImages(root);
    if (imgs.length === 0) return;
    let live = true;
    setState({ hidden: true, spinner: false });
    const t = setTimeout(() => live && setState({ hidden: true, spinner: true }), LOADER_DELAY_MS);
    void waitForImages(imgs).then(() => {
      clearTimeout(t);
      if (live) setState({ hidden: false, spinner: false });
    });
    return () => {
      live = false;
      clearTimeout(t);
      setState({ hidden: false, spinner: false });
    };
  }, [ref, screenKey]);
  return state;
}
