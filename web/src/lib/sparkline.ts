/** Geometry for the chart-run sparkline: position 1 at the top, 200 at the bottom. */
export const MAX_RANK = 200;
/** A movie's weekend box office run is drawn to #50 (scripts/boxoffice_weekly.py DEPTH). */
export const MOVIE_MAX_RANK = 50;
/** The first year with complete weekend box office charts (scripts/boxoffice_weekends.py FIRST_YEAR); earlier movies
 * get a Chart panel that says so. */
export const MOVIE_CHART_FROM = 1982;

export interface Pt {
  x: number;
  y: number;
  rank: number;
}

/** Points laid out across `w`×`h`; null (off the chart) splits the line into separate runs. */
export function runs(points: (number | null)[], w: number, h: number, maxRank = MAX_RANK): Pt[][] {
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
    const y = ((r - 1) / (maxRank - 1)) * h;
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

/** The point closest to `fraction` (0-1) across the chart, skipping gaps; its index or -1. */
export function nearest(points: (number | null)[], fraction: number): number {
  const n = points.length;
  const target = n === 1 ? 0 : fraction * (n - 1);
  let bestI = -1;
  points.forEach((r, i) => {
    if (r != null && (bestI < 0 || Math.abs(i - target) < Math.abs(bestI - target))) bestI = i;
  });
  return bestI;
}

/** The first day of a point's chart week: Billboard dates a chart week by its last day (Saturday). */
export function weekStart(from: string, weeksAfter: number): string {
  const d = new Date(`${from}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + weeksAfter * 7 - 6);
  return d.toISOString().slice(0, 10);
}

/** The Friday of a point's weekend: a movie run's `from` is its first plotted weekend's Friday. */
export function weekendStart(from: string, weeksAfter: number): string {
  const d = new Date(`${from}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + weeksAfter * 7);
  return d.toISOString().slice(0, 10);
}
