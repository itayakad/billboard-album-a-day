import { useRef, useState } from "react";
import type { Movie } from "../types";
import { formatMoney } from "../lib/movies";
import { formatRuntime } from "../lib/runtime";
import { FAN_PICK } from "../lib/community";
import { ChartRun } from "./ChartRun";
import { MOVIE_CHART_FROM } from "../lib/sparkline";
import { HeatSlider } from "./HeatSlider";

interface Props {
  movie: Movie;
  /** The user's rating of this movie, if any. */
  entry?: { heat?: number; review?: string };
  onRate: (heat: number, review: string) => void;
  /** Share the day's game result. */
  onShare?: () => Promise<"shared" | "copied" | "failed">;
  /** Clear the rating (disabled when there's no rating). */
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

/**
 * A movie's page (the weekend pick, once its game is over): the album page's layout (AlbumDetail) with the poster
 * in place of the cover (it isn't a link: we don't send people to streaming services), "director, year" under
 * the title, and six movie stats in place of the album's.
 */
export function MovieDetail({ movie, entry, onRate, onShare, onClear }: Props) {
  const actions = !!(onShare || onClear);
  return (
    <article className="album movie">
      <div className="cover-link poster-frame">
        {movie.poster ? (
          <img className="cover poster" src={movie.poster} alt={`${movie.title} poster`} />
        ) : (
          <div className="cover placeholder poster">
            <span>{movie.title}</span>
          </div>
        )}
      </div>
      <div className="info">
        <h2 className="one-line" title={movie.title}>
          {movie.title}
        </h2>
        <div className={actions ? "title-row" : undefined}>
          {actions && (
            <span className="title-side">
              {onShare && <ShareButton onShare={onShare} />}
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
            </span>
          )}
          <div className="title-text">
            <p className="artist">{[movie.director, movie.year].filter(Boolean).join(", ")}</p>
          </div>
          {actions && (
            // comments and shuffle, as on the album page: shown but off for movies for now
            <span className="title-side">
              <button className="icon-btn round-btn comments-btn" aria-label="Comments" title="Comments" disabled>
                <svg {...ICON}>
                  <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
                </svg>
              </button>
              <button className="icon-btn round-btn" aria-label="Shuffle to a different genre" disabled>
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
        <MoviePanels movie={movie} />
      </div>
    </article>
  );
}

/** The album page's swipeable panels for a movie: its blurb (when it has one), six stats, then its weekend
 * box office run (when it has one; before 1982, a note that there's no chart data). */
export function MoviePanels({ movie }: { movie: Movie }) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  // the Chart panel: the weekend box office run, or (before 1982, when there's no chart data) a note saying so
  const early = !movie.chart && movie.year < MOVIE_CHART_FROM;
  const labels = [movie.blurb && "About", "Stats", (movie.chart || early) && "Chart"].filter(Boolean) as string[];
  const GAP = 16; // keep in sync with .panels gap in styles.css
  const go = (i: number) => ref.current?.scrollTo({ left: i * (ref.current.clientWidth + GAP), behavior: "smooth" });
  return (
    <div className="panels-wrap">
      <div
        className="panels"
        ref={ref}
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth + GAP)))}
      >
        {movie.blurb && (
          <section className="panel blurb-panel" aria-label="About this movie">
            <p className="blurb">
              {movie.blurb}
              {movie.blurbSource && (
                <a className="learn-more" href={movie.blurbSource} target="_blank" rel="noopener noreferrer">
                  Learn More
                </a>
              )}
            </p>
          </section>
        )}
        <section className="panel" aria-label="Movie stats">
          <dl className="stats">
            <div>
              <dt>Rank</dt>
              <dd>{movie.community ? FAN_PICK : movie.rank ? `#${movie.rank}` : "–"}</dd>
            </div>
            <div>
              <dt>Box Office</dt>
              <dd title="Worldwide, in today's dollars">{movie.boxOffice ? formatMoney(movie.boxOffice) : "–"}</dd>
            </div>
            <div>
              <dt title="Wins at the Oscars, Golden Globes, BAFTAs, Cannes, Venice and Berlin">Awards (Oscars)</dt>
              <dd>{movie.awards == null ? "–" : `${movie.awards} (${movie.oscars ?? 0})`}</dd>
            </div>
            <div>
              <dt>Length</dt>
              <dd>{movie.runtime ? formatRuntime(movie.runtime * 60) : "–"}</dd>
            </div>
            <div className="stat-genre">
              <dt>Genre</dt>
              <dd title={movie.genre ?? undefined}>{movie.genre ?? "–"}</dd>
            </div>
            <div className="stat-song">
              <dt>Director</dt>
              <dd title={movie.director ?? undefined}>{movie.director ?? "–"}</dd>
            </div>
          </dl>
        </section>
        {movie.chart && (
          <section className="panel chart-panel" aria-label="Chart run">
            <ChartRun run={movie.chart} movie />
          </section>
        )}
        {early && (
          <section className="panel chart-panel" aria-label="Chart run">
            <p className="chart-run-none">
              Box office charts start in {MOVIE_CHART_FROM}, so movies before then aren't featured.
            </p>
          </section>
        )}
      </div>
      {labels.length > 1 && (
        <div className="dots" role="tablist">
          {labels.map((label, i) => (
            <button
              key={label}
              role="tab"
              aria-selected={page === i}
              aria-label={label}
              className={page === i ? "dot on" : "dot"}
              onClick={() => go(i)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Round share button (iOS share icon); a check for a moment when the result went to the clipboard. */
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
