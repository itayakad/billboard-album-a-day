import type { GameState, Movie, MovieTitle } from "../types";
import { dataUrl } from "./data";
import { EPOCH, daysBetween } from "./schedule";

/** Stills in the scene game: one more each miss or skip. */
export const SCENES = 5;

/** Saturday or Sunday: a movie day (the day's movie replaces the album). */
export function isWeekend(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
}

/** Weekend days from EPOCH up to (not including) `date`: the movie schedule's day count. */
export function weekendIndex(date: string): number {
  const n = daysBetween(EPOCH, date);
  if (n <= 0) return 0;
  const startDow = new Date(`${EPOCH}T00:00:00Z`).getUTCDay();
  let count = Math.floor(n / 7) * 2;
  for (let i = 0; i < n % 7; i++) {
    const dow = (startDow + i) % 7;
    if (dow === 0 || dow === 6) count++;
  }
  return count;
}

/** The movie for a weekend day: movies.json order, one per weekend day, cycling. Null on weekdays or with none. */
/** The weekend day's movie: from the catalogue minus movies flagged excluded (too few stills for the game);
 * those stay in the catalogue, like albums without a song preview. */
export function movieForDate(movies: Movie[], date: string): Movie | null {
  const daily = movies.filter((m) => !m.excluded);
  if (!daily.length || !isWeekend(date)) return null;
  return daily[weekendIndex(date) % daily.length];
}

export async function loadMovies(): Promise<Movie[]> {
  const r = await fetch(dataUrl("movies.json"));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function loadMovieTitles(): Promise<MovieTitle[]> {
  const r = await fetch(dataUrl("movie_titles.json"));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\w\s]/g, "");

/** Titles matching every word of the query (accents and punctuation ignored), best-ranked first. */
export function searchMovies(titles: MovieTitle[], query: string): MovieTitle[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return titles.filter((t) => {
    const hay = fold(`${t.title} ${t.year}`);
    return words.every((w) => hay.includes(w));
  });
}

/** "Movie a Day #N 🎬 3/5" plus a row of squares, like the album share. */
export function movieShareText(n: number, g: GameState, answerId: string, url: string): string {
  const score = g.result === "won" ? `${g.guesses.length}/${SCENES}` : `X/${SCENES}`;
  const squares = Array.from({ length: SCENES }, (_, i) => {
    const x = g.guesses[i];
    if (i >= g.guesses.length) return "⬜";
    return x === answerId ? "🟩" : x === null ? "⬛" : "🟥";
  }).join("");
  return [`Movie a Day #${n} 🎬 ${score}`, squares, url].join("\n");
}

/** "$1.6B", "$420M" */
export function formatMoney(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  return `$${Math.round(n / 1e3)}K`;
}

export type MovieSort = "rank" | "title" | "director" | "year";

const foldText = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** The movie catalogue filtered by a search over title, director, genre and year, then sorted. */
export function filterMovies(movies: Movie[], query: string, sort: MovieSort = "rank"): Movie[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  const hits = movies.filter((m) => {
    const hay = foldText(`${m.title} ${m.director ?? ""} ${m.genre ?? ""} ${m.year}`);
    return words.every((w) => hay.includes(w));
  });
  const rank = (m: Movie) => m.rank ?? Infinity;
  const by: Record<MovieSort, (a: Movie, b: Movie) => number> = {
    rank: (a, b) => rank(a) - rank(b),
    title: (a, b) => a.title.localeCompare(b.title),
    director: (a, b) => (a.director ?? "").localeCompare(b.director ?? "") || rank(a) - rank(b),
    year: (a, b) => a.year - b.year || rank(a) - rank(b),
  };
  return hits.sort(by[sort]);
}
