import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * "Can't find your album/movie? Suggest one": saved to the suggestions table
 * (supabase/migrations/20261210000000_suggestions.sql) for review by hand. Signed-in users only.
 * The form searches iTunes (albums, straight from the browser: no key) or TMDB (movies, through the
 * tmdb-search Edge Function, which keeps the key on the server) so a suggestion is a real, specific item.
 */

export type SuggestionKind = "album" | "movie";

export interface Suggestion {
  kind: SuggestionKind;
  title: string;
  /** Artist (albums) or year / director (movies). */
  creator?: string;
  note?: string;
  /** Picked from search: the iTunes collection id or TMDB movie id. */
  sourceId?: string;
  year?: number | null;
  artwork?: string | null;
}

/** A search result to pick. */
export interface SearchHit {
  id: string;
  title: string;
  creator?: string;
  year: number | null;
  artwork: string | null;
}

/** An item already in the app (to say "already here" instead of taking a suggestion). */
export interface CatalogItem {
  id: string;
  title: string;
  creator?: string | null;
  year?: number | string | null;
  rank?: number;
}

export const MAX_TITLE = 200;
export const MAX_NOTE = 500;

/** The row to insert: trimmed and capped, empty optional fields dropped. Null if there's no title. */
export function suggestionRow(s: Suggestion) {
  const title = s.title.trim().slice(0, MAX_TITLE);
  if (!title) return null;
  const creator = s.creator?.trim().slice(0, MAX_TITLE) || null;
  const note = s.note?.trim().slice(0, MAX_NOTE) || null;
  return {
    kind: s.kind,
    title,
    creator,
    note,
    source_id: s.sourceId ?? null,
    year: s.year ?? null,
    artwork: s.artwork ?? null,
  };
}

export async function submitSuggestion(db: SupabaseClient, s: Suggestion): Promise<void> {
  const row = suggestionRow(s);
  if (!row) return;
  const { error } = await db.from("suggestions").insert(row);
  if (error) throw error;
}

/** iTunes album results → hits (bigger artwork, release year). */
export function itunesHits(data: { results?: Record<string, unknown>[] }): SearchHit[] {
  return (data.results ?? [])
    .filter((r) => r.collectionId && r.collectionName)
    .map((r) => ({
      id: String(r.collectionId),
      title: String(r.collectionName),
      creator: r.artistName ? String(r.artistName) : undefined,
      year: typeof r.releaseDate === "string" ? Number(r.releaseDate.slice(0, 4)) || null : null,
      artwork: typeof r.artworkUrl100 === "string" ? r.artworkUrl100 : null,
    }));
}

export async function searchItunes(query: string, signal?: AbortSignal): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://itunes.apple.com/search?media=music&entity=album&limit=8&term=${encodeURIComponent(q)}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return itunesHits(await r.json());
}

export async function searchTmdb(db: SupabaseClient, query: string): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  const { data, error } = await db.functions.invoke("tmdb-search", { body: { query: q } });
  if (error) throw error;
  return ((data as { results?: SearchHit[] })?.results ?? []).map((h) => ({ ...h, id: String(h.id) }));
}

export const foldTitle = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, "") // "(Deluxe Edition)", "[Remastered]"
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The catalogue item a search hit is, if it's already in the app: same title, and the same artist (albums)
 * or a year within one (movies; release dates differ by country). */
export function alreadyHere(hit: SearchHit, items: CatalogItem[], kind: SuggestionKind): CatalogItem | null {
  const t = foldTitle(hit.title);
  return (
    items.find((it) => {
      if (foldTitle(it.title) !== t) return false;
      if (kind === "album") return !hit.creator || !it.creator || foldTitle(hit.creator) === foldTitle(it.creator);
      return hit.year == null || it.year == null || Math.abs(Number(it.year) - hit.year) <= 1;
    }) ?? null
  );
}
