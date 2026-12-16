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
  /** Built on demand from a listener's suggestion (community_items; rank 0 if it never ranked). */
  community?: boolean;
  /** Community pages: how many albums the ranking holds ("No. 1,412 of 22,840"). */
  rankOf?: number;
}

/** A movie: the weekend pick (movies.json, from scripts/build_movie_data.py; TMDB images). */
export interface Movie {
  id: string;
  title: string;
  year: number;
  /** Poster image URL (portrait, 2:3). */
  poster: string | null;
  /** Place in the 500-movie catalogue. */
  rank?: number;
  /** The scene game's stills, hardest to easiest to guess. */
  stills?: string[];
  /** Minutes. */
  runtime?: number | null;
  director?: string | null;
  genre?: string | null;
  /** Box office in today's dollars. */
  boxOffice?: number | null;
  /** Rotten Tomatoes critic and audience scores (%). */
  critic?: number | null;
  audience?: number | null;
  blurb?: string;
  /** The blurb's Wikipedia source ("Learn More"). */
  blurbSource?: string | null;
  /** Wins at the Oscars, Golden Globes, BAFTAs and the Cannes, Venice and Berlin top prizes, and the Oscars among them. */
  awards?: number | null;
  oscars?: number | null;
  /** Too few stills for the game: in the catalogue, but never the movie of the day. */
  excluded?: boolean;
  /** YouTube trailer URL. */
  trailer?: string | null;
  /** Weekly domestic box office run (scripts/boxoffice_weekly.py); `from`/`to` are weekend Fridays. */
  chart?: ChartRun;
  /** Built on demand from a listener's suggestion (community_items). */
  community?: boolean;
  /** Community pages: how many movies the ranking holds ("No. 912 of 8,676"). */
  rankOf?: number;
  /** [primary, secondary] hex colors from the poster, for the page background (scripts/movie_colors.py). */
  colors?: [string, string];
}

/** A catalogue movie in the guess search (movie_titles.json). */
export interface MovieTitle {
  id: string;
  title: string;
  year: number;
}

/** A weekend day's movie and its scene game (the rating is in AppState.movieRatings, by movie id). */
export interface MovieDay {
  movieId: string;
  game?: GameState;
  /** Finished later, from the calendar: doesn't count toward the streak. */
  late?: boolean;
}

/** Anything shown as a cover on the Profile screen (Mount Rushmore, cover flow): an album or a movie. */
export interface CoverItem {
  id: string;
  title: string;
  /** Album cover or movie poster. */
  artwork: string | null;
}

/** Which collection the Profile screen shows. */
export type Media = "albums" | "movies";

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
  /** Weekend days the user opened, with the scene game (key: local date YYYY-MM-DD). */
  movieDays?: Record<string, MovieDay>;
  /** Ratings given to movies, by movie id (same shape as albumRatings). */
  movieRatings?: Record<string, { heat: number; review?: string; date: string }>;
  /** Collection screen, movies: the user's two favorite movie ids (null = empty slot). */
  movieRushmore?: (string | null)[];
  /** Collection screen: the scene behind the Mount Rushmore (shared by albums and movies). */
  backdrop?: BackdropId;
  /** Calendar: show album covers on days (off by default, so unplayed days aren't spoiled). */
  calendarCovers?: boolean;
}
