import { useEffect, useState } from "react";

export interface Blurb { date: string; albumId: string; blurb: string; source?: string | null }

/** Loads the AI blurb written for a date by the daily GitHub job (null if there isn't one). */
export function useBlurb(date: string, albumId?: string): Blurb | null {
  const [blurb, setBlurb] = useState<Blurb | null>(null);
  useEffect(() => {
    let live = true;
    setBlurb(null);
    fetch(`./blurbs/${date}.json`, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: Blurb | null) => live && b?.blurb && (!albumId || b.albumId === albumId) && setBlurb(b))
      .catch(() => {});
    return () => { live = false; };
  }, [date, albumId]);
  return blurb;
}
