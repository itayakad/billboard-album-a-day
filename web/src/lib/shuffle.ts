import type { Album, AppState } from "../types";

/**
 * Genre families on a spectrum: neighbors sound alike (Rock ~ Alternative), far apart sounds different
 * (Country vs Hip-Hop). A shuffle picks from families at least MIN_DISTANCE steps from the day's album.
 * Genres not listed (Jazz, Soundtrack, Holiday, Classical, none...) are each their own family, off the line.
 */
const SPECTRUM: string[][] = [
  ["Country", "Country pop", "Folk"],
  [
    "Singer/Songwriter",
    "Folk-Rock",
    "Soft Rock",
    "Adult Contemporary",
    "Easy Listening",
    "Vocal",
    "Inspirational",
    "Christian",
  ],
  ["Rock", "Southern Rock", "Glam Rock", "Prog-Rock/Art Rock", "Blues", "Britpop"],
  ["Alternative", "Indie Rock", "New Wave"],
  ["Hard Rock", "Metal", "Punk"],
  ["Pop", "Christmas: Pop", "Karaoke", "Tribute"],
  [
    "Dance",
    "Disco",
    "Electronic",
    "Electro",
    "Electronica",
    "Techno",
    "Downtempo",
    "Ambient",
    "IDM/Experimental",
    "New Age",
  ],
  ["R&B/Soul", "R&B", "Soul", "Funk", "Motown", "Neo-Soul", "Contemporary R&B"],
  ["Hip-Hop/Rap", "Rap/Hip Hop", "Rap", "Hip-Hop", "Emo rap"],
  ["Latin", "Urbano latino", "Reggaeton", "Afrobeats", "Roots Reggae"],
];
const POSITION = new Map(SPECTRUM.flatMap((genres, i) => genres.map((g) => [g, i] as const)));
export const MIN_DISTANCE = 2;

/** Steps between two albums' genres on the spectrum. Off-spectrum genres are far from everything except
 * the exact same genre; an album with no genre is far from everything. */
export function genreDistance(a: string | null, b: string | null): number {
  if (!a || !b) return Infinity;
  const pa = POSITION.get(a);
  const pb = POSITION.get(b);
  if (pa === undefined || pb === undefined) return a === b ? 0 : Infinity;
  return Math.abs(pa - pb);
}

/** Album ids already in the user's history (their days and ratings), which a shuffle never picks. */
export function historyIds(state: AppState): Set<string> {
  return new Set([...Object.values(state.days).map((d) => d.albumId), ...Object.keys(state.albumRatings ?? {})]);
}

/** A random album in a far-off genre from the day's album, skipping `skip` ids. Falls back to any different
 * family (distance 1) if nothing is far enough; null if nothing is left. */
export function pickShuffle(albums: Album[], day: Album, skip: Set<string>, rand = Math.random): Album | null {
  const open = albums.filter((a) => a.id !== day.id && !skip.has(a.id));
  for (const min of [MIN_DISTANCE, 1]) {
    const pool = open.filter((a) => genreDistance(day.genre, a.genre) >= min);
    if (pool.length) return pool[Math.floor(rand() * pool.length)];
  }
  return null;
}
