import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Album, BackdropId, GameState } from "../types";
import { CLIP_SECONDS, MAX_TRIES, clipLength } from "../lib/game";
import { previewUrl } from "../lib/preview";
import { audioFor } from "../lib/player";
import { searchCatalog } from "../lib/collection";

interface Props {
  album: Album;
  /** Every album, for the guess search. */
  albums: Album[];
  game: GameState;
  byId: Map<string, Album>;
  /** An album id, or null to skip to a longer clip. */
  onGuess: (albumId: string | null) => void;
  onGiveUp: () => void;
  /** For a past day opened from the calendar: "Dec 2nd" (titles the game "Name Dec 2nd's album"). */
  day?: string;
  /** The user's backdrop: the game takes its sky colors, like the Collection and the calendar. */
  theme?: BackdropId;
  /** The album's colors as theme variables (lib/colors albumTheme), over the backdrop's. */
  vars?: Record<string, string>;
}

const TOTAL = CLIP_SECONDS[CLIP_SECONDS.length - 1];

/** Heardle-style: play a clip of the day's album, guess it; each miss or skip unlocks more of the clip. */
export function SnippetGame({ album, albums, game, byId, onGuess, onGiveUp, day, theme = "sunset", vars }: Props) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const raf = useRef(0);
  // Set when the last guess starts the full clip for the result sheet: leaving the game then doesn't stop it.
  const finishing = useRef(false);
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const len = clipLength(game);
  const tried = new Set(game.guesses);
  const hits = useMemo(
    () =>
      query.trim()
        ? searchCatalog(albums, query)
            .filter((a) => !tried.has(a.id))
            .slice(0, 5)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [albums, query, game.guesses],
  );

  const stop = () => {
    cancelAnimationFrame(raf.current);
    audio.current?.pause();
    setPlaying(false);
  };
  // Stop the clip when leaving the game (unless the game just ended and the result sheet is playing it).
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      if (!finishing.current) audio.current?.pause();
    },
    [],
  );

  const toggle = async () => {
    if (playing) return stop();
    setError(false);
    try {
      if (!audio.current) {
        const url = await previewUrl(album);
        if (!url) throw new Error("no clip");
        audio.current = audioFor(url);
      }
      const a = audio.current;
      a.currentTime = 0;
      await a.play();
      setPlaying(true);
      const tick = () => {
        setPos(a.currentTime);
        if (a.currentTime >= len || a.ended) return stop();
        raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
    } catch {
      setError(true);
      setPlaying(false);
    }
  };

  const guess = (id: string | null) => {
    stop();
    // A right guess or the last try ends the game: start the whole clip now, inside the tap (iOS needs it),
    // for the result sheet to play while it's open.
    if (id === album.id || game.guesses.length + 1 >= MAX_TRIES) {
      const url = audio.current?.src || album.preview?.url;
      if (url) {
        const a = (audio.current = audioFor(url));
        a.currentTime = 0;
        finishing.current = true;
        a.play()?.catch(() => {});
      }
    }
    setQuery("");
    setPos(0);
    onGuess(id);
  };

  return (
    <section className={`game theme-${theme}`} style={vars as CSSProperties} aria-label="Guess today's album">
      <p className="game-title">{day ? `Name ${day}'s album` : "Name today's album"}</p>
      <button
        className={`game-play${playing ? " playing" : ""}`}
        onClick={toggle}
        aria-label={playing ? "Stop clip" : `Play ${len} second clip`}
      >
        <span className="game-play-icon" aria-hidden="true">
          {playing ? "■" : "▶"}
        </span>
        <span className="game-play-len">{len}s</span>
      </button>
      {error && <p className="game-error">Couldn't play the clip. Try again, or just show the album.</p>}
      <div className="game-bar" aria-hidden="true">
        <div className="game-bar-unlocked" style={{ width: `${(len / TOTAL) * 100}%` }} />
        <div className="game-bar-pos" style={{ width: `${(Math.min(pos, len) / TOTAL) * 100}%` }} />
        {CLIP_SECONDS.slice(0, -1).map((s) => (
          <span key={s} className="game-bar-tick" style={{ left: `${(s / TOTAL) * 100}%` }} />
        ))}
      </div>
      <ol className="game-guesses">
        {Array.from({ length: MAX_TRIES }, (_, i) => {
          const g = game.guesses[i];
          const a = g ? byId.get(g) : undefined;
          return (
            <li key={i} className={i < game.guesses.length ? (g === null ? "skip" : "miss") : ""}>
              {i < game.guesses.length ? (a ? `✗ ${a.title} — ${a.performer}` : "Skipped") : ""}
            </li>
          );
        })}
      </ol>
      <div className="game-input">
        {hits.length > 0 && (
          <ul className="game-hits" role="listbox">
            {hits.map((a) => (
              <li key={a.id}>
                <button role="option" aria-selected="false" onClick={() => guess(a.id)}>
                  <b>{a.title}</b> <span>{a.performer}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          type="search"
          placeholder="Search for the album…"
          aria-label="Guess the album"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && hits[0] && guess(hits[0].id)}
        />
      </div>
      <div className="game-actions">
        <button className="game-skip" onClick={() => guess(null)}>
          {game.guesses.length < MAX_TRIES - 1
            ? `Skip (+${CLIP_SECONDS[game.guesses.length + 1] - len}s)`
            : "Skip (last try)"}
        </button>
        <button className="game-giveup link" onClick={onGiveUp}>
          Just show me the album
        </button>
      </div>
    </section>
  );
}
