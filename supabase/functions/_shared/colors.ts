// Port of scripts/album_colors.py (keep in sync): two representative cover colors for the page background.
// palette() is a median cut over the pixels, close to PIL's MEDIANCUT but not identical (the main color can come
// out a shade off); pickColors() is an exact port.

type RGB = [number, number, number];

/** The image's k main colors with pixel counts, most common first. `pixels` is RGB triples. */
export function palette(pixels: RGB[], k = 6): [RGB, number][] {
  // a histogram of unique colors (so one color is never cut in two), split by median cut
  const hist = new Map<number, [RGB, number]>();
  for (const p of pixels) {
    const key = (p[0] << 16) | (p[1] << 8) | p[2];
    const e = hist.get(key);
    if (e) e[1]++;
    else hist.set(key, [p, 1]);
  }
  type Box = [RGB, number][];
  const size = (b: Box) => b.reduce((n, e) => n + e[1], 0);
  let boxes: Box[] = [[...hist.values()]];
  while (boxes.length < k) {
    // split the box with the widest channel range, at the pixel-weighted median of that channel
    let best = -1, ch = 0, widest = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const [p] of b) {
          if (p[c] < lo) lo = p[c];
          if (p[c] > hi) hi = p[c];
        }
        if (hi - lo > widest) [widest, best, ch] = [hi - lo, i, c];
      }
    });
    if (best < 0) break;
    const b = [...boxes[best]].sort((x, y) => x[0][ch] - y[0][ch]);
    const half = size(b) / 2;
    let acc = 0, cut = 1;
    for (let i = 0; i < b.length - 1; i++) {
      acc += b[i][1];
      cut = i + 1;
      if (acc >= half) break;
    }
    boxes = [...boxes.slice(0, best), b.slice(0, cut), b.slice(cut), ...boxes.slice(best + 1)];
  }
  return boxes
    .map((b): [RGB, number] => {
      const n = size(b);
      const s = b.reduce((a, [p, w]) => [a[0] + p[0] * w, a[1] + p[1] * w, a[2] + p[2] * w], [0, 0, 0]);
      return [[Math.round(s[0] / n), Math.round(s[1] / n), Math.round(s[2] / n)], n];
    })
    .sort((a, b) => b[1] - a[1]);
}

const hex = (c: RGB) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");

/** colorsys.rgb_to_hls → [light, sat] */
function lightSat([r, g, b]: RGB): [number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  const l = (mx + mn) / 2;
  if (mx === mn) return [l, 0];
  const s = l <= 0.5 ? (mx - mn) / (mx + mn) : (mx - mn) / (2 - mx - mn);
  return [l, s];
}

/** album_colors.pick_colors: primary = common and colorful; secondary = the next notable color unlike it. */
export function pickColors(swatches: [RGB, number][]): [string, string] {
  const total = swatches.reduce((n, s) => n + s[1], 0) || 1;
  const score = ([c, n]: [RGB, number]) => {
    const [light, sat] = lightSat(c);
    const usable = 1 - Math.abs(light - 0.5) * 1.4;
    return (n / total) * (0.25 + sat) * Math.max(usable, 0.05);
  };
  const ranked = [...swatches].sort((a, b) => score(b) - score(a));
  const primary = ranked[0][0];
  const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const secondary = ranked.slice(1).find(([c]) => dist(c, primary) > 60)?.[0] ?? ranked[Math.min(1, ranked.length - 1)][0];
  return [hex(primary), hex(secondary)];
}

/** RGBA bytes (any size) → RGB pixels sampled on a 64×64 grid, like resizing to 64×64. */
export function sample(data: Uint8Array, width: number, height: number, n = 64): RGB[] {
  const out: RGB[] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (Math.floor(((y + 0.5) * height) / n) * width + Math.floor(((x + 0.5) * width) / n)) * 4;
      out.push([data[i], data[i + 1], data[i + 2]]);
    }
  return out;
}
