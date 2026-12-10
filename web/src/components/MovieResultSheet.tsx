import { useState, type CSSProperties } from "react";
import { SCENES } from "../lib/movies";
import type { BackdropId, GameState, Movie } from "../types";
import { Sheet } from "./Sheet";

interface Props {
  movie: Movie;
  game: GameState;
  onShare: () => Promise<"shared" | "copied" | "failed">;
  onClose: () => void;
  theme?: BackdropId;
}

/** "Got it in 3": slides up when the scene game ends (won, or out of tries), like the album's ResultSheet, with
 * the movie's poster and name, the share icon in the title row, and a link to its trailer (YouTube) in place of
 * the album's clip. Closing it (tap outside, swipe or Esc) shows the movie. */
export function MovieResultSheet({ movie, game, onShare, onClose, theme = "sunset" }: Props) {
  const won = game.result === "won";
  const n = game.guesses.length;
  const [shared, setShared] = useState<string | null>(null);
  const share = async () => {
    const r = await onShare();
    if (r !== "shared") {
      setShared(r === "copied" ? "Copied!" : "Couldn't share");
      setTimeout(() => setShared(null), 2000);
    }
  };
  const title = won ? (n === 1 ? "Got it in 1! 🎯" : `Got it in ${n}!`) : "Out of tries";
  return (
    <Sheet
      title={title}
      subtitle={won ? undefined : `It was this one. ${n}/${SCENES} tries used.`}
      onClose={onClose}
      action={
        <button className="icon-btn round-btn result-share" aria-label={shared ?? "Share your result"} onClick={share}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {shared === "Copied!" ? (
              <path d="M5 12l5 5L20 7" />
            ) : (
              <>
                <path d="M12 3v12M7 8l5-5 5 5" />
                <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
              </>
            )}
          </svg>
        </button>
      }
      className={`cal-sheet result-sheet theme-${theme}`}
      style={{} as CSSProperties}
    >
      <div className="result">
        <div className="result-now">
          {movie.poster ? (
            <img className="result-poster" src={movie.poster} alt="" />
          ) : (
            <span className="result-poster" aria-hidden="true" />
          )}
          <div className="result-info">
            <h3>{movie.title}</h3>
            <p>{[movie.director, movie.year].filter(Boolean).join(", ")}</p>
            {movie.trailer && (
              <a className="result-trailer" href={movie.trailer} target="_blank" rel="noopener noreferrer">
                ▶ Watch the trailer
              </a>
            )}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
