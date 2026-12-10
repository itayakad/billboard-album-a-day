import type { SupabaseClient } from "@supabase/supabase-js";
import type { Album, Movie } from "../types";

/**
 * Album and movie pages built on demand from a listener's pick (Suggest an album/movie): the build-item Edge
 * Function makes them (supabase/functions/build-item) and saves them in community_items, which everyone reads.
 * They're never an album or movie of the day; they show under "Suggested by listeners" in All Albums/Movies.
 */

export interface Community {
  albums: Album[];
  movies: Movie[];
}

type Row = { kind: "album" | "movie"; data: Record<string, unknown> };

/** Rows → items, with community set and a missing rank as 0 (shown as "Suggested"). */
export function fromRows(rows: Row[]): Community {
  const out: Community = { albums: [], movies: [] };
  for (const r of rows) {
    if (!r?.data || typeof r.data.id !== "string") continue;
    if (r.kind === "album")
      out.albums.push({ ...(r.data as unknown as Album), community: true, rank: Number(r.data.rank) || 0 });
    else if (r.kind === "movie") out.movies.push({ ...(r.data as unknown as Movie), community: true });
  }
  return out;
}

export async function loadCommunity(db: SupabaseClient): Promise<Community> {
  const { data, error } = await db
    .from("community_items")
    .select("kind,data")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return fromRows((data ?? []) as Row[]);
}

export class BuildError extends Error {
  constructor(public reason: "limit" | "signin" | "failed") {
    super(reason);
  }
}

/** Build (or fetch, if someone already did) the page for an iTunes album or TMDB movie. */
export async function buildItem(db: SupabaseClient, kind: "album" | "movie", sourceId: string): Promise<Album | Movie> {
  const { data, error } = await db.functions.invoke("build-item", { body: { kind, sourceId } });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    throw new BuildError(status === 429 ? "limit" : status === 401 ? "signin" : "failed");
  }
  const item = (data as { item?: Record<string, unknown> })?.item;
  if (!item) throw new BuildError("failed");
  return fromRows([{ kind, data: item }])[kind === "album" ? "albums" : "movies"][0];
}

/** The page title for an item opened from a list: its rank, or "Suggested" if it never ranked. */
export const rankLabel = (rank: number | undefined | null) => (rank ? `No. ${rank.toLocaleString()}` : "Suggested");
