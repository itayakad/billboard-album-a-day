/** Whether the app has something to show, so the launch splash can leave. Set once by App. */
let ready = false;
const listeners = new Set<() => void>();

export function markReady(): void {
  if (ready) return;
  ready = true;
  listeners.forEach((l) => l());
}

export function isReady(): boolean {
  return ready;
}

export function onReady(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether the splash still covers the screen (until it starts fading). */
let showing = true;

export function isSplashShowing(): boolean {
  return showing;
}

export function splashLeaving(): void {
  if (!showing) return;
  showing = false;
  listeners.forEach((l) => l());
}

/** The splash background; also the page color under the iOS status bar while it shows (lib/pageColor.ts). */
export const SPLASH_BG = "#02031a";

/** For tests only. */
export function resetReady(): void {
  ready = false;
  showing = true;
  listeners.clear();
}

/** How long the splash stays up at minimum (ms), even if the app is ready sooner. */
export const SPLASH_MIN_MS = 1800;
/** Length of the fade-out (ms); matches `.splash.leaving` in styles.css. */
export const SPLASH_FADE_MS = 400;

/** The Heatwave mark: one wave whose amplitude swells toward the middle, as an SVG path. */
export function wavePath(width = 300, height = 140, cycles = 4.5, steps = 180): string {
  const mid = height / 2;
  const amp = mid * 0.82;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // bell-shaped envelope, peaking a little right of center like the logo
    const env = Math.exp(-((t - 0.52) ** 2) / 0.045);
    const y = mid - amp * env * Math.sin(t * cycles * 2 * Math.PI);
    pts.push(`${(t * width).toFixed(1)},${y.toFixed(1)}`);
  }
  return `M${pts.join("L")}`;
}
