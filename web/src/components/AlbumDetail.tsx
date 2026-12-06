import { PROVIDERS, type Album, type Provider } from "../types";
import { HeatSlider } from "./HeatSlider";
import { InfoPanels } from "./InfoPanels";
import { ProviderLogo } from "./ProviderLogo";

interface Props {
  album: Album;
  /** The user's rating of this album, if any. */
  entry?: { heat?: number; review?: string };
  provider?: Provider;
  /** Snippet game result for this day ("3/6", "X/6", "skipped"), if played. */
  score?: string | null;
  onRate: (heat: number, review: string) => void;
  /** Today: show an album in a different genre (button right of the title). */
  onShuffle?: () => void;
  /** Today, when shuffled: back to the album of the day (button left of the title). */
  onRestore?: () => void;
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

export function AlbumDetail({ album, entry, provider, score, onRate, onShuffle, onRestore }: Props) {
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
        <div className={onShuffle ? "title-row" : undefined}>
          {onShuffle && (
            <span className="title-side">
              {onRestore && (
                <button className="icon-btn round-btn" aria-label="Restore the album of the day" onClick={onRestore}>
                  <svg {...ICON}>
                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>
              )}
            </span>
          )}
          <div className="title-text">
            <h2>{album.title}</h2>
            <p className="artist">
              {album.performer}, {album.releaseYear}
              {score && score !== "skipped" && <span className="game-score"> · 🎧 {score}</span>}
            </p>
          </div>
          {onShuffle && (
            <span className="title-side">
              <button className="icon-btn round-btn" aria-label="Shuffle to a different genre" onClick={onShuffle}>
                <svg {...ICON}>
                  <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
                </svg>
              </button>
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
