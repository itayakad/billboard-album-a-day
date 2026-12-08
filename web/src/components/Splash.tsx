import { useEffect, useSyncExternalStore, useState } from "react";
import { isReady, onReady, splashLeaving, SPLASH_FADE_MS, SPLASH_MIN_MS, wavePath } from "../lib/splash";

/** The Heatwave logo mark: the wave stroked in the cold-to-hot heat gradient. */
export function HeatwaveMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-20 -20 340 180" aria-hidden="true">
      <defs>
        <linearGradient id="hw-heat" x1="0" y1="0" x2="300" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1e90ff" />
          <stop offset="0.3" stopColor="#e9c46a" />
          <stop offset="0.5" stopColor="#ffa514" />
          <stop offset="0.75" stopColor="#ff5a1f" />
          <stop offset="1" stopColor="#e0103a" />
        </linearGradient>
      </defs>
      <path
        className="hw-wave"
        d={wavePath()}
        pathLength={1}
        fill="none"
        stroke="url(#hw-heat)"
        strokeWidth={22}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Launch screen: the wave draws in from cold to hot, then the name appears.
 * Stays at least SPLASH_MIN_MS and until the app is ready (lib/splash.ts), then fades out over the app.
 * `ready` overrides the signal (tests).
 */
export default function Splash({ ready: readyProp }: { ready?: boolean }) {
  const signal = useSyncExternalStore(onReady, isReady);
  const ready = readyProp ?? signal;
  const [minDone, setMinDone] = useState(false);
  const [phase, setPhase] = useState<"show" | "leaving" | "gone">("show");

  useEffect(() => {
    const t = setTimeout(() => setMinDone(true), SPLASH_MIN_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!ready || !minDone || phase !== "show") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("leaving");
    splashLeaving();
  }, [ready, minDone, phase]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const t = setTimeout(() => setPhase("gone"), SPLASH_FADE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "gone") return null;
  return (
    <div className={`splash${phase === "leaving" ? " leaving" : ""}`} role="status" aria-label="Loading Heatwave">
      <HeatwaveMark className="splash-mark" />
      <div className="splash-name">Heatwave</div>
    </div>
  );
}

/** The simpler loader between screens: just the wave, pulsing, centered over the page. */
export function PageLoader() {
  return (
    <div className="page-loader" role="status" aria-label="Loading">
      <HeatwaveMark className="page-loader-mark" />
    </div>
  );
}
