import { useEffect, useState, type CSSProperties } from "react";
import { MAX_TRIES } from "../lib/game";
import { currentAudio, stopAudio } from "../lib/player";
import type { Album, BackdropId, GameState } from "../types";
import { Sheet } from "./Sheet";

interface Props {
  album: Album;
  game: GameState;
  onShare: () => Promise<"shared" | "copied" | "failed">;
  onClose: () => void;
  theme?: BackdropId;
  vars?: Record<string, string>;
}

/** "Got it in 3": slides up when the snippet game ends (won, or out of tries), with the album's name, the
 * share icon in the title row, while the whole clip plays (play/pause beside the name). Closing it (tap outside, swipe or Esc)
 * stops the clip and shows the album. */
export function ResultSheet({ album, game, onShare, onClose, theme = "sunset", vars }: Props) {
  const won = game.result === "won";
  const n = game.guesses.length;
  const [playing, setPlaying] = useState(() => !!currentAudio() && !currentAudio()!.paused);
  const [shared, setShared] = useState<string | null>(null);

  useEffect(() => {
    const a = currentAudio();
    if (!a) return;
    const on = () => setPlaying(true);
    const off = () => setPlaying(false);
    a.addEventListener("play", on);
    a.addEventListener("pause", off);
    a.addEventListener("ended", off);
    return () => {
      a.removeEventListener("play", on);
      a.removeEventListener("pause", off);
      a.removeEventListener("ended", off);
    };
  }, []);

  const close = () => {
    stopAudio();
    onClose();
  };
  const toggle = () => {
    const a = currentAudio();
    if (!a) return;
    if (a.paused) a.play()?.catch(() => {});
    else a.pause();
  };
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
      subtitle={won ? undefined : `It was this one. ${n}/${MAX_TRIES} tries used.`}
      onClose={close}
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
      style={vars as CSSProperties}
    >
      <div className="result">
        <div className="result-now">
          <button
            className={`result-play${playing ? " playing" : ""}`}
            onClick={toggle}
            aria-label={playing ? "Pause the clip" : "Play the clip"}
          >
            {playing ? (
              <span className="result-eq" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : (
              <span aria-hidden="true">▶</span>
            )}
          </button>
          <div className="result-info">
            <h3>{album.title}</h3>
            <p>
              {album.performer}, {album.releaseYear}
            </p>
            {album.preview?.track && <p className="result-track">♪ {album.preview.track}</p>}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
