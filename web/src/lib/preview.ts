import type { Album } from "../types";

/** A playable clip URL for the album: stored for iTunes; asked fresh from Deezer (its URLs expire). Deezer's
 * API has no CORS, so it's called with JSONP. */
export async function previewUrl(album: Album): Promise<string | null> {
  const p = album.preview;
  if (!p) return null;
  if (p.url) return p.url;
  if (!p.deezerId) return null;
  const track = await jsonp<{ preview?: string }>(`https://api.deezer.com/track/${p.deezerId}?output=jsonp`);
  return track.preview || null;
}

let n = 0;
export function jsonp<T>(url: string, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const cb = `__dz${Date.now()}_${n++}`;
    const w = window as unknown as Record<string, unknown>;
    const s = document.createElement("script");
    const done = () => {
      delete w[cb];
      s.remove();
      clearTimeout(t);
    };
    const t = setTimeout(() => {
      done();
      reject(new Error("timeout"));
    }, timeoutMs);
    w[cb] = (data: T) => {
      done();
      resolve(data);
    };
    s.onerror = () => {
      done();
      reject(new Error("load failed"));
    };
    s.src = `${url}${url.includes("?") ? "&" : "?"}callback=${cb}`;
    document.head.appendChild(s);
  });
}
