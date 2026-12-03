import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { startAutoUpdate } from "./lib/autoUpdate";

startAutoUpdate();

// iOS Home Screen apps can report a viewport shorter than the screen (blank strip under the nav).
// In standalone mode use the real screen height; elsewhere the visible window height.
function setAppHeight() {
  const standalone =
    (navigator as { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches;
  const portrait = innerHeight >= innerWidth;
  const h = standalone
    ? portrait
      ? Math.max(screen.width, screen.height)
      : Math.min(screen.width, screen.height)
    : innerHeight;
  document.documentElement.style.setProperty("--app-h", `${h}px`);
}
setAppHeight();
addEventListener("resize", setAppHeight);
addEventListener("orientationchange", () => setTimeout(setAppHeight, 300));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
