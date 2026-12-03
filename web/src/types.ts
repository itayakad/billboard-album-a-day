export interface Album {
  id: string;
  title: string;
  performer: string;
  peak: number;
  weeks_charted: number;
  artwork: string | null;
  appleUrl: string | null;
  releaseYear: string;
  genre: string | null;
  spotifySearchUrl: string;
  youtubeSearchUrl: string;
}

/** One entry per calendar day the user opened the app. */
export interface DayEntry {
  albumId: string;
  stars?: number; // 1-5
  review?: string;
}

export interface AppState {
  version: 2;
  days: Record<string, DayEntry>; // key: local date YYYY-MM-DD
}
