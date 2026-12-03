import { useEffect, useState } from "react";

export interface Blurb {
  date: string;
  albumId: string;
  blurb: string;
  source?: string | null;
}

/** Loads the AI blurb written for a date by the daily GitHub job (null if there isn't one). */
export function useBlurb(date: string, albumId?: string): Blurb | null {
  // Remember which request the loaded blurb belongs to, so a stale one is never shown.
  const key = `${date}|${albumId ?? ""}`;
  const [loaded, setLoaded] = useState<{ key: string; blurb: Blurb } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`./blurbs/${date}.json`, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: Blurb | null) => {
        if (live && b?.blurb && (!albumId || b.albumId === albumId)) setLoaded({ key, blurb: b });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [date, albumId, key]);
  return loaded?.key === key ? loaded.blurb : null;
}
