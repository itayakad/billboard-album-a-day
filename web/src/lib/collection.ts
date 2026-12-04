import type { Album, AppState, BackdropId } from "../types";

export const BACKDROPS: { id: BackdropId; label: string }[] = [
  { id: "sunset", label: "Sunset Peaks" },
  { id: "night", label: "Night Sky" },
  { id: "retro", label: "Retro Wave" },
  { id: "alpine", label: "Alpine" },
];

/** An album the user has discovered: the latest day it was shown, and their rating if any. */
export interface Discovered {
  album: Album;
  date: string;
  heat?: number;
}

export type SortKey = "recent" | "hottest" | "coldest" | "year" | "title";

export const SORTS: { key: SortKey; label: string }[] = [
  { key: "recent", label: "Most recent" },
  { key: "hottest", label: "Hottest" },
  { key: "coldest", label: "Coldest" },
  { key: "year", label: "Release year" },
  { key: "title", label: "Title A–Z" },
];

/** Albums from days up to today (never future days), one entry per album, newest first. */
export function discovered(state: AppState, byId: Map<string, Album>, todayDate: string): Discovered[] {
  const seen = new Map<string, Discovered>();
  for (const date of Object.keys(state.days).sort().reverse()) {
    if (date > todayDate) continue;
    const e = state.days[date];
    const album = byId.get(e.albumId);
    if (album && !seen.has(album.id)) seen.set(album.id, { album, date, heat: e.heat });
  }
  return [...seen.values()];
}

/**
 * Your Albums: every album the user has rated, one per album with its latest rating, newest first. Covers
 * ratings on their days (up to today) and ratings given from All Albums (`albumRatings`).
 */
export function rated(state: AppState, byId: Map<string, Album>, todayDate: string): Discovered[] {
  const out = new Map<string, Discovered>();
  const offer = (albumId: string, date: string, heat: number) => {
    const album = byId.get(albumId);
    const cur = out.get(albumId);
    if (album && date <= todayDate && (!cur || date > cur.date)) out.set(albumId, { album, date, heat });
  };
  for (const [date, e] of Object.entries(state.days)) if (e.heat !== undefined) offer(e.albumId, date, e.heat);
  for (const [id, r] of Object.entries(state.albumRatings ?? {})) offer(id, r.date, r.heat);
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** The latest day (up to today) an album was the user's album of the day, preferring a rated day. */
export function albumDay(state: AppState, albumId: string, todayDate: string): string | null {
  const days = Object.keys(state.days)
    .filter((d) => d <= todayDate && state.days[d].albumId === albumId)
    .sort()
    .reverse();
  return days.find((d) => state.days[d].heat !== undefined) ?? days[0] ?? null;
}

/** Sorted copy. Unrated albums go last for hottest/coldest. */
export function sortDiscovered(list: Discovered[], key: SortKey): Discovered[] {
  const out = [...list];
  const heat = (d: Discovered, missing: number) => d.heat ?? missing;
  if (key === "recent") out.sort((a, b) => b.date.localeCompare(a.date));
  if (key === "hottest") out.sort((a, b) => heat(b, -1) - heat(a, -1));
  if (key === "coldest") out.sort((a, b) => heat(a, 101) - heat(b, 101));
  if (key === "year") out.sort((a, b) => a.album.releaseYear.localeCompare(b.album.releaseYear));
  if (key === "title") out.sort((a, b) => a.album.title.localeCompare(b.album.title));
  return out;
}

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "");

export type CatalogSort = "rank" | "title" | "artist" | "year";

/** The full catalogue filtered by a search over title, artist, genre and year, then sorted. */
export function searchCatalog(albums: Album[], query: string, sort: CatalogSort = "rank"): Album[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const hits = albums.filter((a) => {
    const hay = fold(`${a.title} ${a.performer} ${a.genre ?? ""} ${a.releaseYear}`);
    return words.every((w) => hay.includes(w));
  });
  const by: Record<CatalogSort, (a: Album, b: Album) => number> = {
    rank: (a, b) => a.rank - b.rank,
    title: (a, b) => a.title.localeCompare(b.title),
    artist: (a, b) => a.performer.localeCompare(b.performer),
    year: (a, b) => a.releaseYear.localeCompare(b.releaseYear) || a.rank - b.rank,
  };
  return hits.sort(by[sort]);
}

/** Put an album in a Rushmore slot (0-3). An album can only be in one slot; it moves if already placed. */
export function setRushmoreSlot(current: (string | null)[] | undefined, slot: number, albumId: string | null) {
  const next = [0, 1, 2, 3].map((i) => current?.[i] ?? null);
  if (albumId) for (let i = 0; i < 4; i++) if (next[i] === albumId) next[i] = null;
  next[slot] = albumId;
  return next;
}
