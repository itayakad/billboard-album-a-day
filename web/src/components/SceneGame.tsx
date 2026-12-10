import { useMemo, useState, type CSSProperties } from "react";
import type { BackdropId, GameState, Movie, MovieTitle } from "../types";
import { SCENES, searchMovies } from "../lib/movies";

interface Props {
  movie: Movie;
  /** Every catalogue movie, for the guess search. */
  titles: MovieTitle[];
  game: GameState;
  /** A movie id, or null to skip to the next still. */
  onGuess: (movieId: string | null) => void;
  onGiveUp: () => void;
  /** For a past day opened from the calendar: "Dec 5th" (titles the game "Name Dec 5th's movie"). */
  day?: string;
  theme?: BackdropId;
  vars?: Record<string, string>;
}

/**
 * The weekend game: guess the movie from its stills. One still to start, one more after each miss or skip (up to
 * five, hardest to easiest); stills already unlocked stay as thumbnails to look back at. Same layout and styles as
 * the album snippet game (SnippetGame), with the stills in place of the play button.
 */
export function SceneGame({ movie, titles, game, onGuess, onGiveUp, day, theme = "sunset", vars }: Props) {
  const stills = (movie.stills ?? []).slice(0, SCENES);
  const unlocked = Math.min(game.guesses.length + 1, stills.length);
  const [shown, setShown] = useState<number | null>(null);
  const current = shown !== null && shown < unlocked ? shown : unlocked - 1;
  const [query, setQuery] = useState("");
  const byId = useMemo(() => new Map(titles.map((t) => [t.id, t])), [titles]);
  const tried = new Set(game.guesses);
  const hits = useMemo(
    () =>
      searchMovies(titles, query)
        .filter((t) => !tried.has(t.id))
        .slice(0, 5),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [titles, query, game.guesses],
  );

  const guess = (id: string | null) => {
    setQuery("");
    setShown(null); // jump to the newly unlocked still
    onGuess(id);
  };

  return (
    <section
      className={`game scene-game theme-${theme}`}
      style={vars as CSSProperties}
      aria-label="Guess today's movie"
    >
      <p className="game-title">{day ? `Name ${day}'s movie` : "Name today's movie"}</p>
      <figure className="scene-still">
        {stills[current] && (
          <img key={stills[current]} src={stills[current]} alt={`Scene ${current + 1} of ${SCENES}`} />
        )}
        <figcaption className="scene-count">
          {current + 1}/{SCENES}
        </figcaption>
      </figure>
      <div className="scene-thumbs" role="tablist" aria-label="Scenes">
        {Array.from({ length: SCENES }, (_, i) =>
          i < unlocked && stills[i] ? (
            <button
              key={i}
              role="tab"
              aria-selected={i === current}
              aria-label={`Scene ${i + 1}`}
              className={i === current ? "scene-thumb on" : "scene-thumb"}
              onClick={() => setShown(i)}
            >
              <img src={stills[i]} alt="" />
            </button>
          ) : (
            <span key={i} className="scene-thumb locked" aria-hidden="true">
              {i + 1}
            </span>
          ),
        )}
      </div>
      <ol className="game-guesses">
        {Array.from({ length: SCENES }, (_, i) => {
          const g = game.guesses[i];
          const t = g ? byId.get(g) : undefined;
          return (
            <li key={i} className={i < game.guesses.length ? (g === null ? "skip" : "miss") : ""}>
              {i < game.guesses.length ? (t ? `✗ ${t.title} (${t.year})` : "Skipped") : ""}
            </li>
          );
        })}
      </ol>
      <div className="game-input">
        {hits.length > 0 && (
          <ul className="game-hits" role="listbox">
            {hits.map((t) => (
              <li key={t.id}>
                <button role="option" aria-selected="false" onClick={() => guess(t.id)}>
                  <b>{t.title}</b> <span>{t.year}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          type="search"
          placeholder="Search for the movie…"
          aria-label="Guess the movie"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && hits[0] && guess(hits[0].id)}
        />
      </div>
      <div className="game-actions">
        <button className="game-skip" onClick={() => guess(null)}>
          {game.guesses.length < SCENES - 1 ? "Skip (next scene)" : "Skip (last try)"}
        </button>
        <button className="game-giveup link" onClick={onGiveUp}>
          Just show me the movie
        </button>
      </div>
    </section>
  );
}
