import { useEffect, useState } from "react";
import { dataUrl } from "./data";

/** colors.json: album id -> [primary, secondary] hex colors taken from the cover. */
export type ColorsFile = Record<string, [string, string]>;

let cache: Promise<ColorsFile> | null = null;
const loadColors = () =>
  (cache ??= fetch(dataUrl("colors.json"))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({})));

export function useAlbumColors(albumId?: string): [string, string] | undefined {
  const [colors, setColors] = useState<ColorsFile>({});
  useEffect(() => {
    loadColors().then(setColors);
  }, []);
  return albumId ? colors[albumId] : undefined;
}

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

/**
 * A cover color made safe as a background behind white text: lightness clamped into a dark band and
 * saturation softened, so a bright red cover gives a deep red glow and a white cover a dark grey.
 */
export function tint(hex: string, maxLight = 0.32, minLight = 0.12): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#111214";
  const [h, s, l] = hexToHsl(hex);
  const light = Math.min(maxLight, Math.max(minLight, l * 0.6));
  const sat = Math.min(s * 0.85, 0.7);
  return `hsl(${Math.round(h)} ${Math.round(sat * 100)}% ${Math.round(light * 100)}%)`;
}
