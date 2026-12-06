/** Geometry for the chart-run sparkline: position 1 at the top, 200 at the bottom. */
export const MAX_RANK = 200;

export interface Pt {
  x: number;
  y: number;
  rank: number;
}

/** Points laid out across `w`×`h`; null (off the chart) splits the line into separate runs. */
export function runs(points: (number | null)[], w: number, h: number): Pt[][] {
  const n = points.length;
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  points.forEach((r, i) => {
    if (r == null) {
      if (cur.length) out.push(cur);
      cur = [];
      return;
    }
    const x = n === 1 ? w / 2 : (i / (n - 1)) * w;
    const y = ((r - 1) / (MAX_RANK - 1)) * h;
    cur.push({ x, y, rank: r });
  });
  if (cur.length) out.push(cur);
  return out;
}

/** SVG path for one run of points. */
export const pathOf = (run: Pt[]) => run.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");

/** The best (lowest) position and where it first happens. */
export function best(points: (number | null)[]): { rank: number; index: number } | null {
  let b: { rank: number; index: number } | null = null;
  points.forEach((r, i) => {
    if (r != null && (!b || r < b.rank)) b = { rank: r, index: i };
  });
  return b;
}
