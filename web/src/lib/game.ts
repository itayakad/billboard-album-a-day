import type { Album, DayEntry, GameState } from "../types";

/** How much of the clip each try plays, in seconds (Heardle-style). */
export const CLIP_SECONDS = [1, 2, 4, 7, 11, 16];
export const MAX_TRIES = CLIP_SECONDS.length;

export const newGame = (): GameState => ({ guesses: [] });

/** Seconds of clip unlocked so far. */
export const clipLength = (g: GameState) => CLIP_SECONDS[Math.min(g.guesses.length, MAX_TRIES - 1)];

/** A guess (album or movie id) or a skip (null). Ends the game on a right guess or the last of `tries`. */
export function play(g: GameState, guess: string | null, answerId: string, tries = MAX_TRIES): GameState {
  if (g.result) return g;
  const guesses = [...g.guesses, guess];
  const result = guess === answerId ? "won" : guesses.length >= tries ? "lost" : undefined;
  return { guesses, result };
}

export const giveUp = (g: GameState): GameState => (g.result ? g : { ...g, result: "skipped" });

/** The day's album is hidden behind the game until it's won, lost or skipped. Albums already rated (or
 * without a clip) go straight to the album. */
export function needsGame(album: Album, entry?: Pick<DayEntry, "heat" | "game">): boolean {
  if (!album.preview || entry?.heat !== undefined) return false;
  return !entry?.game?.result;
}

/** "3/6", "X/6" or "skipped" for a finished game. */
export function score(g?: GameState): string | null {
  if (!g?.result) return null;
  if (g.result === "skipped") return "skipped";
  return g.result === "won" ? `${g.guesses.length}/${MAX_TRIES}` : `X/${MAX_TRIES}`;
}
