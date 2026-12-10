import type { AppState, DayEntry, GameState, MovieDay } from "../types";
import { MAX_TRIES } from "./game";

export const SITE_URL = "https://itayakad.github.io/billboard-album-a-day/";

/** A day counts toward the streak once its game is won or lost, or its album is rated. */
export const played = (e?: DayEntry) =>
  !!e && (e.game?.result === "won" || e.game?.result === "lost" || e.heat !== undefined);

function prevDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** A weekend movie day counts once its scene game is won or lost, or the movie was rated that day. */
export const moviePlayed = (m: MovieDay | undefined, d: string, ratings?: AppState["movieRatings"]) =>
  !!m && (m.game?.result === "won" || m.game?.result === "lost" || ratings?.[m.movieId]?.date === d);

/** Days in a row played on the day itself, ending today (or yesterday, if today isn't played yet). Days
 * caught up later from the calendar (`late`) don't count. On weekends, playing the movie (or the album, from
 * before movies) keeps the streak going. */
export function streak(
  days: Record<string, DayEntry>,
  today: string,
  movieDays: AppState["movieDays"] = {},
  movieRatings?: AppState["movieRatings"],
): number {
  const onTime = (d: string) =>
    (played(days[d]) && !days[d]?.late) || (moviePlayed(movieDays[d], d, movieRatings) && !movieDays[d]?.late);
  let d = onTime(today) ? today : prevDay(today);
  let n = 0;
  while (onTime(d)) {
    n++;
    d = prevDay(d);
  }
  return n;
}

/** Wordle-style squares: 🟥 wrong guess, ⬜ skipped clip, 🟩 the right guess. */
export function squares(g: GameState, answerId: string): string {
  return g.guesses.map((x) => (x === answerId ? "🟩" : x === null ? "⬜" : "🟥")).join("");
}

export function shareText(dayNumber: number, g: GameState, answerId: string): string {
  const score = g.result === "won" ? `${g.guesses.length}/${MAX_TRIES}` : `X/${MAX_TRIES}`;
  return [`Album a Day #${dayNumber} 🎧 ${score}`, squares(g, answerId), SITE_URL].join("\n");
}

/** Link that opens an album's page in the app. */
export const albumUrl = (id: string) => `${SITE_URL}?album=${encodeURIComponent(id)}`;

/** Sharing an album whose game hasn't been played: just the album, linked to its page. Today's album links
 * to the home page instead, so the link doesn't give away today's game. */
export const albumShareText = (id: string, todayId?: string) =>
  ["Check out this album!", id === todayId ? SITE_URL : albumUrl(id)].join("\n");

/** The album a shared link points at (`?album=<id>`), or null. */
export const linkedAlbum = (href: string = window.location.href) => new URL(href).searchParams.get("album");

/** The share sheet where there is one (phones), else the clipboard. Returns what happened. */
export async function share(text: string): Promise<"shared" | "copied" | "failed"> {
  try {
    if (navigator.share) {
      await navigator.share({ text });
      return "shared";
    }
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch (e) {
    return (e as Error)?.name === "AbortError" ? "shared" : "failed";
  }
}
