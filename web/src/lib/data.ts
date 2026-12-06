import type { Album } from "../types";

declare const __BUILD_ID__: string;

/**
 * URL for a data file in public/, versioned by build. GitHub Pages lets browsers cache files for 10 minutes,
 * so without this a phone that auto-updated to a new deploy could keep showing the previous albums.
 */
export const dataUrl = (file: string, build: string = __BUILD_ID__) => `./${file}?v=${build}`;

/**
 * Every album with everything shown about it (links, top song, colors, stats, blurb), in schedule order:
 * collection.json, the one data file (written by the scripts in scripts/).
 */
export async function loadAlbums(): Promise<Album[]> {
  const r = await fetch(dataUrl("collection.json"));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
