import { useEffect } from "react";

/**
 * Colors the iPhone status bar / Dynamic Island area to match the page.
 *
 * Since Safari 26, iOS samples the status bar color from the page: a `position: fixed`, full-width
 * element at the top with a solid background-color, else the body's background-color. Our tinted
 * backdrop is a gradient (no background-color), so the bar fell back to black. The app renders a
 * thin fixed `.status-tint` strip in the glow's top color, and this hook mirrors that color onto
 * <html> (fallback when no strip qualifies) and the theme-color meta tag (changing the meta makes Safari re-sample).
 */
export function useStatusTint(color: string) {
  useEffect(() => {
    // <html>, not <body>: a body background would paint over the fixed backdrop glow (z-index -1).
    document.documentElement.style.backgroundColor = color;
    // Replace the tag rather than edit it: iOS Home Screen apps can ignore in-place content changes.
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = color;
    document.head.appendChild(meta);
  }, [color]);
}
