import { useEffect } from "react";

/**
 * Tells iOS the color at the top of the page.
 *
 * With the translucent status bar the page already draws behind the clock, but iOS 26 adds a soft
 * legibility fade under the status bar, colored from the page's background color (and theme-color).
 * Our backgrounds are gradients on fixed layers, so the page background stayed near-black and the
 * fade showed as a dark "shadow" at the top. This sets <html>'s background color and theme-color to
 * the color actually at the top of the current screen, so the fade blends in.
 */
export function usePageColor(color: string) {
  useEffect(() => {
    document.documentElement.style.backgroundColor = color;
    // replace the tag rather than edit it: iOS Home Screen apps can ignore in-place changes
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = color;
    document.head.appendChild(meta);
  }, [color]);
}
