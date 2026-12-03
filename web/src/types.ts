export interface Album {
  id: string;
  rank: number;
  title: string;
  performer: string;
  peak: number;
  weeks_charted: number;
  weeks_top100: number;
  artwork: string | null;
  appleUrl: string;
  releaseYear: string;
  genre: string | null;
  spotifySearchUrl: string;
}

/** One entry per calendar day the user opened the app. */
export interface DayEntry {
  albumId: string;
  stars?: number; // 1-5
  review?: string;
}

export type Provider = "spotify" | "apple";

export const PROVIDERS: Record<Provider, { label: string; url: (a: Album) => string }> = {
  spotify: { label: "Spotify", url: (a) => a.spotifySearchUrl },
  apple: { label: "Apple Music", url: (a) => a.appleUrl },
};

export interface AppState {
  version: 2;
  provider?: Provider;
  days: Record<string, DayEntry>; // key: local date YYYY-MM-DD
}
