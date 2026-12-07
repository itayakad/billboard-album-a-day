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

/**
 * The album's colors as the theme variables the calendar and the snippet game use (--theme-1 top of the
 * gradient, --theme-2 bottom, --theme-line outlines), so they match the album's background glow. Undefined
 * without colors (they fall back to the backdrop's theme).
 */
export function albumTheme(colors?: string[] | null): Record<string, string> | undefined {
  if (!colors?.length || !/^#[0-9a-f]{6}$/i.test(colors[0])) return undefined;
  const [h, s] = hexToHsl(colors[0]);
  return {
    "--theme-1": tint(colors[0]),
    "--theme-2": tint(colors[1] ?? colors[0], 0.16, 0.08),
    "--theme-line": `hsl(${Math.round(h)} ${Math.round(Math.min(s, 0.6) * 100)}% 70% / 0.35)`,
  };
}
