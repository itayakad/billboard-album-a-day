import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { HeatwaveMark } from "./Splash";

const STEPS = {
  album: ["Finding the album", "Pulling its chart run", "Grabbing the tracks", "Writing the blurb"],
  movie: ["Finding the movie", "Pulling posters and stills", "Counting the awards", "Writing the blurb"],
};

/**
 * Shown while a listener's pick is being built (build-item takes about half a minute): the screen dims and
 * the Heatwave wave fills in cold to hot as a progress bar, with what it's working on underneath.
 */
export function BuildingOverlay({ kind }: { kind: "album" | "movie" }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS[kind].length - 1)), 7000);
    return () => clearInterval(t);
  }, [kind]);
  return createPortal(
    <div className="building" role="status" aria-live="polite">
      <p className="building-title">Hang tight, getting the details…</p>
      <HeatwaveMark className="building-mark" />
      <p className="building-step" key={step}>
        {STEPS[kind][step]}
      </p>
    </div>,
    document.body,
  );
}
