import { useState } from "react";
import { PROVIDERS, type Album, type Provider } from "../types";
import { HeatSlider } from "./HeatSlider";
import { InfoPanels } from "./InfoPanels";
import { ProviderLogo } from "./ProviderLogo";

interface Props {
  album: Album;
  /** The user's rating of this album, if any. */
  entry?: { heat?: number; review?: string };
  provider?: Provider;
  onRate: (heat: number, review: string) => void;
  /** Share the day's game result (button right of Shuffle). */
  onShare?: () => Promise<"shared" | "copied" | "failed">;
  /** Today: show an album in a different genre (button right of the title). */
  onShuffle?: () => void;
  /** Today, when shuffled: back to the album of the day (takes the Share button's place). */
  onRestore?: () => void;
  /** Today: open the album's comment thread (disabled while the server isn't reachable). */
  onComments?: () => void;
  /** Comments on this album, shown as a badge on the button. */
  commentCount?: number;
  /** Today: clear the rating (button left of Comments; disabled when there's no rating). */
  onClear?: () => void;
}

const ICON = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function AlbumDetail({
  album,
  entry,
  provider,
  onRate,
  onShare,
  onShuffle,
  onRestore,
  onClear,
  onComments,
  commentCount,
}: Props) {
  // Today and an album opened from a list both get the button row (clear and comments; shuffle only on Today)
  const actions = !!(onShuffle || onClear);
  const comments = (
    <button
      className="icon-btn round-btn comments-btn"
      aria-label={commentCount ? `Comments (${commentCount})` : "Comments"}
      title="Comments"
      disabled={!onComments}
      onClick={onComments}
    >
      <svg {...ICON}>
        <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
      </svg>
      {!!commentCount && <span className="comment-badge">{commentCount > 99 ? "99+" : commentCount}</span>}
    </button>
  );
  return (
    <article className="album">
      <a
        className="cover-link"
        href={PROVIDERS[provider ?? "spotify"].url(album)}
        target="_blank"
        rel="noreferrer"
        title={`Listen on ${PROVIDERS[provider ?? "spotify"].label}`}
      >
        {album.artwork ? (
          <img className="cover" src={album.artwork} alt={`${album.title} cover`} />
        ) : (
          <div className="cover placeholder">
            <span>{album.title}</span>
          </div>
        )}
        <span className="cover-badge">
          <ProviderLogo provider={provider ?? "spotify"} />
        </span>
      </a>
      <div className="info">
        <h2 className="one-line" title={album.title}>
          {album.title}
        </h2>
        <div className={actions ? "title-row" : undefined}>
          {actions && (
            <span className="title-side">
              {onClear && (
                <button
                  className="icon-btn round-btn clear-rating"
                  aria-label="Clear rating"
                  title="Clear rating"
                  disabled={entry?.heat === undefined}
                  onClick={onClear}
                >
                  <svg {...ICON}>
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              )}
              {onShuffle && comments}
            </span>
          )}
          <div className="title-text">
            <p className="artist">
              {album.performer}, {album.releaseYear}
            </p>
          </div>
          {actions && (
            // Today: shuffle and share; an album opened from a list: comments (opposite Clear rating)
            <span className="title-side">
              {!onShuffle && comments}
              {onShuffle && (
                <button className="icon-btn round-btn" aria-label="Shuffle to a different genre" onClick={onShuffle}>
                  <svg {...ICON}>
                    <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
                  </svg>
                </button>
              )}
              {onRestore ? (
                <button className="icon-btn round-btn" aria-label="Restore the album of the day" onClick={onRestore}>
                  <svg {...ICON}>
                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>
              ) : (
                onShare && <ShareButton onShare={onShare} />
              )}
            </span>
          )}
        </div>
        <div className="rate">
          <HeatSlider value={entry?.heat} onChange={(h) => onRate(h, entry?.review ?? "")} />
        </div>
        <InfoPanels album={album} />
      </div>
    </article>
  );
}

/** Round share button (iOS share icon); shows a check for a moment when the result went to the clipboard. */
function ShareButton({ onShare }: { onShare: () => Promise<"shared" | "copied" | "failed"> }) {
  const [done, setDone] = useState<"copied" | "failed" | null>(null);
  const click = async () => {
    const r = await onShare();
    if (r === "shared") return;
    setDone(r);
    setTimeout(() => setDone(null), 2000);
  };
  const label = done === "copied" ? "Copied!" : done === "failed" ? "Couldn't share" : "Share your result";
  return (
    <button className="icon-btn round-btn" aria-label={label} title={label} onClick={click}>
      <svg {...ICON}>
        {done === "copied" ? (
          <path d="M5 12l5 5L20 7" />
        ) : (
          <>
            <path d="M12 3v12M7 8l5-5 5 5" />
            <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
          </>
        )}
      </svg>
    </button>
  );
}
