export interface Album {
  id: number;
  rank: number;
  title: string;
  performer: string;
  debut_week: string;
  peak: number;
  weeks_charted: number;
  weeks_top100: number;
  z: number;
  artwork: string | null;
  appleUrl: string | null;
  releaseYear: string;
  genre: string | null;
  spotifySearchUrl: string;
  youtubeSearchUrl: string;
}

export type OrderMode = "shuffled" | "best-first" | "best-last";

export interface Rating {
  stars: number; // 1-5
  review?: string;
  date: string; // YYYY-MM-DD
}

export interface AppState {
  version: 1;
  seed: number;
  mode: OrderMode;
  order: number[]; // album ids
  startDate: string;
  queueIndex: number; // index into order of the current album
  currentSince: string; // date the current album became current
  ratings: Record<number, Rating>;
  skipped: Record<number, string>; // id -> date skipped
}
