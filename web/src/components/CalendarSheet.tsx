import { useState, type CSSProperties } from "react";
import { albumForDate } from "../lib/schedule";
import { needsGame } from "../lib/game";
import { monthGrid, monthTitle, months, openable } from "../lib/calendar";
import { movieForDate } from "../lib/movies";
import type { Album, AppState, BackdropId, DayEntry, Movie } from "../types";
import { Sheet } from "./Sheet";

interface Props {
  albums: Album[];
  byId: Map<string, Album>;
  days: Record<string, DayEntry>;
  today: string;
  /** Day currently shown on Today (ringed). */
  shown: string;
  /** Weekend movies (lib/movies): Saturdays and Sundays show the movie's poster and state, not the album. */
  movies?: Movie[];
  movieDays?: AppState["movieDays"];
  movieRatings?: AppState["movieRatings"];
  /** Days in a row played, shown right of the "Calendar" title (also when 0). */
  streak?: number;
  covers: boolean;
  onCovers: (on: boolean) => void;
  onPick: (date: string) => void;
  onClose: () => void;
  /** The user's backdrop: the sheet takes its sky colors, like the Collection's sheets. */
  theme?: BackdropId;
  /** The shown album's colors as theme variables (lib/colors albumTheme), over the backdrop's. */
  vars?: Record<string, string>;
}

/** Every day since the first, a month at a time: the album's cover, or a blank square for a day whose game
 * is still to play while covers are off. */
export function CalendarSheet({
  albums,
  byId,
  days,
  today,
  shown,
  streak,
  movies = [],
  movieDays = {},
  movieRatings = {},
  covers,
  onCovers,
  onPick,
  onClose,
  theme = "sunset",
  vars,
}: Props) {
  const all = months(today);
  const [i, setI] = useState(Math.max(0, all.indexOf(shown.slice(0, 7))));
  const ym = all[i] ?? all[all.length - 1];

  return (
    <Sheet
      title="Calendar"
      onClose={onClose}
      className={`cal-sheet theme-${theme}`}
      style={vars as CSSProperties}
      titleExtra={
        streak !== undefined && (
          <span className="streak-chip" role="img" aria-label={`${streak}-day streak`} title={`${streak}-day streak`}>
            🔥{streak}
          </span>
        )
      }
      action={
        <label className="cal-toggle">
          <span>Show covers</span>
          <input type="checkbox" role="switch" checked={covers} onChange={(e) => onCovers(e.target.checked)} />
        </label>
      }
    >
      <div className="cal">
        <div className="cal-nav">
          <button
            className="icon-btn round-btn"
            aria-label="Previous month"
            disabled={i === 0}
            onClick={() => setI(i - 1)}
          >
            ‹
          </button>
          <div className="cal-month">
            <h3>{monthTitle(ym)}</h3>
          </div>
          <button
            className="icon-btn round-btn"
            aria-label="Next month"
            disabled={i >= all.length - 1}
            onClick={() => setI(i + 1)}
          >
            ›
          </button>
        </div>
        <div className="cal-grid" role="grid" aria-label={monthTitle(ym)}>
          {["S", "M", "T", "W", "T", "F", "S"].map((d, k) => (
            <span key={k} className={k === 0 || k === 6 ? "cal-wd weekend" : "cal-wd"} aria-hidden="true">
              {d}
            </span>
          ))}
          {monthGrid(ym).map((d, k) => {
            // Saturday and Sunday columns (the grid starts on Sunday): movie days, styled apart
            const we = k % 7 === 0 || k % 7 === 6 ? " weekend" : "";
            if (!d) return <span key={k} />;
            const n = Number(d.slice(8));
            if (!openable(d, today)) {
              return (
                <span key={d} className={`cal-day off${we}`} aria-hidden="true">
                  {n}
                </span>
              );
            }
            const movie = movieForDate(movies, d);
            if (movie) {
              const md = movieDays[d]?.movieId === movie.id ? movieDays[d] : undefined;
              const rated = movieRatings[movie.id] !== undefined;
              const mState = rated ? "rated" : md ? "seen" : "missed";
              const done = rated || md?.game?.result === "won" || md?.game?.result === "lost";
              const showPoster = covers || done;
              return (
                <button
                  key={d}
                  className={`cal-day movie ${showPoster ? mState : "blank"}${we}${d === today ? " is-today" : ""}${d === shown ? " is-shown" : ""}`}
                  aria-label={`${d}, movie${rated ? ", rated" : mState === "missed" ? ", missed" : ""}`}
                  onClick={() => onPick(d)}
                >
                  {showPoster && movie.poster ? <img src={movie.poster} alt="" loading="lazy" /> : null}
                  <span className="cal-n">{n}</span>
                </button>
              );
            }
            const e = days[d];
            const album = (e && byId.get(e.albumId)) || albumForDate(albums, d);
            const heat = e?.heat;
            const state = heat !== undefined ? "rated" : e ? "seen" : "missed";
            // With covers off, only days whose game is still to play are hidden: a finished, rated or
            // clip-less day has nothing left to spoil.
            const showCover = covers || !needsGame(album, e);
            const cls = `cal-day ${showCover ? state : "blank"}${we}${d === today ? " is-today" : ""}${d === shown ? " is-shown" : ""}`;
            return (
              <button
                key={d}
                className={cls}
                aria-label={`${d}${heat !== undefined ? ", rated" : state === "missed" ? ", missed" : ""}`}
                onClick={() => onPick(d)}
              >
                {showCover && album.artwork ? <img src={album.artwork} alt="" loading="lazy" /> : null}
                <span className="cal-n">{n}</span>
              </button>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
