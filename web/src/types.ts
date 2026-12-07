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
  /** Filled in by the data scripts (scripts/README.md); any of it may be missing. */
  topSong?: string;
  /** [primary, secondary] hex colors from the cover. */
  colors?: [string, string];
  stats?: AlbumStats;
  blurb?: string;
  blurbSource?: string | null;
  /** Never an album of the day (no audio preview); still listed in All Albums. scripts/daily_exclusions.py */
  excluded?: boolean;
  /** 30-second clip for the snippet game (scripts/previews.py). Deezer clips are fetched fresh by id. */
  preview?: AlbumPreview;
  /** Billboard 200 run for the chart panel (scripts/chart_history.py): best position per time slice. */
  chart?: ChartRun;
  /** Total length in seconds (scripts/runtime.py), the Length stat. */
  runtime?: number | null;
}

export interface ChartRun {
  from: string;
  to: string;
  points: (number | null)[];
  /** Each point's chart week, in weeks after `from` (null where points is). */
  weeks?: (number | null)[];
}

export interface AlbumPreview {
  source: "itunes" | "deezer";
  track: string;
  url?: string;
  deezerId?: string;
}

/** The snippet game for one day. `guesses`: album ids, null for a skipped clip. */
export interface GameState {
  guesses: (string | null)[];
  result?: "won" | "lost" | "skipped";
}

export interface AlbumStats {
  weeks_at_1: number;
  weeks_top10: number;
  first: string;
  last: string;
  tracks?: number | null;
}

/** One entry per calendar day the user opened the app. */
export interface DayEntry {
  albumId: string;
  heat?: number; // 0 (ice cold) - 100 (scorching)
  review?: string;
  game?: GameState;
  /** Today shows a shuffled album instead of the album of the day (until Restore). `seen`: ids shuffled to. */
  shuffle?: { shownId: string; seen: string[] };
  /** Finished (game or rating) after its day, from the calendar: doesn't count toward the streak. */
  late?: boolean;
}

export type Provider = "spotify" | "apple";

export const PROVIDERS: Record<Provider, { label: string; url: (a: Album) => string }> = {
  spotify: { label: "Spotify", url: (a) => a.spotifyUrl ?? a.spotifySearchUrl },
  apple: { label: "Apple Music", url: (a) => a.appleUrl },
};

export type BackdropId = "sunset" | "night" | "retro" | "alpine";

export interface AppState {
  version: 2;
  provider?: Provider;
  unit?: "F" | "C";
  days: Record<string, DayEntry>; // key: local date YYYY-MM-DD
  /**
   * Ratings given to albums that weren't one of the user's days (rated from All Albums), by album id.
   * `date` is when it was rated. Ratings of an album on its own day stay in `days`.
   */
  albumRatings?: Record<string, { heat: number; review?: string; date: string }>;
  /** Collection screen: the user's four favorite album ids, left to right (null = empty slot). */
  rushmore?: (string | null)[];
  /** Collection screen: the scene behind the Mount Rushmore. */
  backdrop?: BackdropId;
  /** Calendar: show album covers on days (off by default, so unplayed days aren't spoiled). */
  calendarCovers?: boolean;
}
