import { vi } from "vitest";
import type { Album, Movie } from "../types";

export const album = (over: Partial<Album> = {}): Album => ({
  id: "a1",
  rank: 546,
  title: "Tattoo You",
  performer: "The Rolling Stones",
  peak: 1,
  weeks_charted: 59,
  weeks_top100: 42,
  artwork: null,
  appleUrl: "https://music.apple.com/x",
  releaseYear: "1981",
  genre: "Rock",
  spotifySearchUrl: "https://open.spotify.com/search/x",
  ...over,
});

export const ALBUMS: Album[] = [
  album(),
  album({ id: "a2", rank: 10, title: "Loose", performer: "Nelly Furtado", releaseYear: "2006" }),
  album({ id: "a3", rank: 99, title: "Tragic Kingdom", performer: "No Doubt", releaseYear: "1995" }),
];

/** What collection.json adds for a1 (Tattoo You): the full record the app shows. */
export const A1_EXTRAS: Partial<Album> = {
  spotifyUrl: "https://open.spotify.com/album/tattoo",
  topSong: "Start Me Up",
  runtime: 2580,
  colors: ["#e21b38", "#300f15"],
  stats: { weeks_at_1: 9, weeks_top10: 22, first: "1981-09-12", last: "2021-11-13", tracks: 11 },
};

/** collection.json for tests: ALBUMS with a1's extras and a2's colors. */
export const COLLECTION: Album[] = ALBUMS.map((a) =>
  a.id === "a1" ? { ...a, ...A1_EXTRAS } : a.id === "a2" ? { ...a, colors: ["#b41b22", "#4a141b"] } : a,
);

/** Routes for the fake fetch: URL substring -> JSON body (undefined = 404). Edit per test. */
/** movies.json for tests (not served by default: weekends show the album unless a test adds it). */
export const MOVIES: Movie[] = [
  {
    id: "m1",
    rank: 1,
    title: "The Dark Knight",
    year: 2008,
    poster: "https://img/poster.jpg",
    colors: ["#1a2b3c", "#445566"],
    stills: ["https://img/1.jpg", "https://img/2.jpg", "https://img/3.jpg", "https://img/4.jpg", "https://img/5.jpg"],
    runtime: 152,
    director: "Christopher Nolan",
    genre: "Action",
    boxOffice: 1_551_535_127,
    critic: 94,
    audience: 94,
    awards: 4,
    oscars: 2,
  },
];
export const MOVIE_TITLES = [
  { id: "m1", title: "The Dark Knight", year: 2008 },
  { id: "m2", title: "The Godfather", year: 1972 },
  { id: "m3", title: "The Dark Knight Rises", year: 2012 },
];

export const routes: Record<string, unknown> = {};

export function resetFetch() {
  for (const k of Object.keys(routes)) delete routes[k];
  Object.assign(routes, {
    "collection.json": COLLECTION,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const key = Object.keys(routes).find((k) => String(url).includes(k));
      const body = key === undefined ? undefined : routes[key];
      return { ok: body !== undefined, status: body === undefined ? 404 : 200, json: async () => body } as Response;
    }),
  );
}
