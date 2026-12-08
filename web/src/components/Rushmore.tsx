import type { Album, BackdropId } from "../types";
import { BackdropBack, BackdropFront } from "./Backdrop";

const art = (a: Album, size = "400x400") => a.artwork?.replace("600x600", size) ?? null;

/** The user's four favorite albums standing on a mountain ridge, over the chosen backdrop. */
export function Rushmore({
  backdrop,
  slots,
  onSlot,
  onEditBackdrop,
  land,
}: {
  backdrop: BackdropId;
  slots: (Album | null)[];
  /** Tap a slot to choose its album. Omit for a static preview. */
  onSlot?: (slot: number) => void;
  onEditBackdrop?: () => void;
  /** Draw only the mountains and covers (the sky is drawn behind, by the page). */
  land?: boolean;
}) {
  return (
    <div className={`rushmore rushmore-${backdrop}`}>
      <BackdropBack id={backdrop} layer={land ? "land" : undefined} wide={land} />
      <div className="rushmore-covers">
        {/* four peaks, one behind each cover, rising just over it (sized from the covers, so they line up
            at every width) */}
        {[0, 1, 2, 3].map((i) => (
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
        {[0, 1, 2, 3].map((i) => {
          const a = slots[i] ?? null;
          const src = a && art(a);
          const label = a ? `Favorite ${i + 1}: ${a.title}` : `Choose favorite ${i + 1}`;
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
      <BackdropFront id={backdrop} wide={land} />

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
