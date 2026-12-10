import type { BackdropId, CoverItem } from "../types";
import { BackdropBack, BackdropFront } from "./Backdrop";
import { MovieSceneBack, MovieSceneFront } from "./MovieScene";

const art = (a: CoverItem, size = "400x400") => a.artwork?.replace("600x600", size) ?? null;

/**
 * The user's favorites over the chosen backdrop: four albums standing on a mountain ridge, or (posters)
 * two movie posters at an outdoor screening (MovieScene.tsx) in the same colors, with no mountains.
 */
export function Rushmore({
  backdrop,
  slots,
  onSlot,
  onEditBackdrop,
  land,
  posters,
}: {
  backdrop: BackdropId;
  slots: (CoverItem | null)[];
  /** Tap a slot to choose its album. Omit for a static preview. */
  onSlot?: (slot: number) => void;
  onEditBackdrop?: () => void;
  /** Draw only the mountains and covers (the sky is drawn behind, by the page). */
  land?: boolean;
  /** Movies: two portrait posters, no peaks. */
  posters?: boolean;
}) {
  const count = posters ? 2 : 4;
  const spots = Array.from({ length: count }, (_, i) => i);
  const noun = posters ? "movie" : "";
  return (
    <div className={`rushmore rushmore-${backdrop}${posters ? " rushmore-posters" : ""}`}>
      {posters ? (
        <>
          {/* the page draws the sky behind the land; a preview draws its own */}
          {!land && <BackdropBack id={backdrop} layer="sky" />}
          <MovieSceneBack backdrop={backdrop} />
        </>
      ) : (
        <BackdropBack id={backdrop} layer={land ? "land" : undefined} wide={land} />
      )}
      <div className="rushmore-covers">
        {/* four peaks, one behind each cover, rising just over it (sized from the covers, so they line up
            at every width); movie posters stand on the scene without them */}
        {(posters ? [] : spots).map((i) => (
          <svg
            key={`peak${i}`}
            className={`rm-peak rm-peak-${i}`}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {/* the slopes carry on below the box (overflow), down behind the near ridge, so the peak
                doesn't end in a flat line above the hills */}
            <path className="rm-peak-lit" d="M-15 130L50 0L115 130Z" />
            <path className="rm-peak-shade" d="M50 0L115 130H65.6Z" />
            <path className="rm-peak-snow" d="M50 0L40 20L47 17L52 22L57 16L61 20Z" />
            <path className="rm-peak-edge" d="M-15 130L50 0L115 130" />
          </svg>
        ))}
        {spots.map((i) => {
          const a = slots[i] ?? null;
          const src = a && art(a);
          const label = a
            ? `Favorite ${noun ? noun + " " : ""}${i + 1}: ${a.title}`
            : `Choose favorite ${noun ? noun + " " : ""}${i + 1}`;
          const face = src ? (
            <img src={src} alt="" />
          ) : a ? (
            <span className="rm-text">{a.title}</span>
          ) : (
            <span className="rm-plus">+</span>
          );
          return onSlot ? (
            <button
              key={i}
              className={`rm-slot rm-${i}${a ? "" : " empty"}`}
              aria-label={label}
              onClick={() => onSlot(i)}
            >
              {face}
            </button>
          ) : (
            <div key={i} className={`rm-slot rm-${i}${a ? "" : " empty"}`} aria-hidden="true">
              {face}
            </div>
          );
        })}
      </div>
      {posters ? <MovieSceneFront backdrop={backdrop} /> : <BackdropFront id={backdrop} wide={land} />}

      {onEditBackdrop && (
        <button className="rushmore-edit" aria-label="Change backdrop" onClick={onEditBackdrop}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
            <path d="M13.5 6.5l4 4" />
          </svg>
        </button>
      )}
    </div>
  );
}
