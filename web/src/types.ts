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
  spotifyUrl?: string;
}

/** One entry per calendar day the user opened the app. */
export interface DayEntry {
  albumId: string;
  heat?: number; // 0 (ice cold) - 100 (scorching)
  review?: string;
}

export type Provider = "spotify" | "apple";

export const PROVIDERS: Record<Provider, { label: string; url: (a: Album) => string }> = {
  spotify: { label: "Spotify", url: (a) => a.spotifyUrl ?? a.spotifySearchUrl },
  apple: { label: "Apple Music", url: (a) => a.appleUrl },
};

export interface AppState {
  version: 2;
  provider?: Provider;
  unit?: "F" | "C";
  days: Record<string, DayEntry>; // key: local date YYYY-MM-DD
}
