// Pure helpers shared by the build-item Edge Function and tested from the app's Vitest suite
// (web/src/lib/buildItem.test.ts). Ports of rank_albums.normalize, chart_history.run and extra_stats.

/** rank_albums.normalize: lowercase, drop punctuation (keep letters, digits, _ and spaces), squeeze spaces. */
export function normalize(s: string): string {
  return (s ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The app's album id: sha1(normalize(title)|normalize(performer))[:10]. */
export async function albumId(title: string, performer: string): Promise<string> {
  const data = new TextEncoder().encode(`${normalize(title)}|${normalize(performer)}`);
  const hash = await crypto.subtle.digest("SHA-1", data);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 10);
}

/** Title variants to try against the Billboard names: as given, then without "(Deluxe…)", " - EP" and the like. */
export function titleVariants(title: string): string[] {
  const out = [title];
  const bare = title
    .replace(/\s*[([][^)\]]*(edition|deluxe|remaster|version|expanded|anniversary|bonus|explicit)[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+(EP|Single)$/i, "")
    .trim();
  if (bare && bare !== title) out.push(bare);
  const noParens = title.replace(/\s*[([].*?[)\]]\s*/g, " ").trim();
  if (noParens && !out.includes(noParens)) out.push(noParens);
  return out;
}

export interface Week {
  week: string; // YYYY-MM-DD
  rank: number;
}

const POINTS = 80;
const GAP_WEEKS = 4;
const MISSING_WEEK = "1976-07-03";
const DAY = 86400000;
const weeksBetween = (a: string, b: string) => Math.floor((Date.parse(b) - Date.parse(a)) / DAY / 7);

/** chart_history.stints: stretches on the chart, split where it was off for more than `gap` weeks. */
export function stints(weeks: Week[], gap = GAP_WEEKS): [number, number][][] {
  const out: [number, number][][] = [];
  let prev: string | null = null;
  const start = weeks[0].week;
  for (const w of weeks) {
    if (prev === null || weeksBetween(prev, w.week) > gap) out.push([]);
    out[out.length - 1].push([weeksBetween(start, w.week), w.rank]);
    prev = w.week;
  }
  return out;
}

/** chart_history.shrink: `weeks` cut into `n` equal slices, the best-ranked week of each. */
export function shrink(weeks: [number, number][], n: number): [number, number][] {
  if (weeks.length <= n) return weeks;
  const m = weeks.length;
  return Array.from({ length: n }, (_, i) => {
    const lo = Math.floor((i * m) / n);
    const slice = weeks.slice(lo, Math.max(Math.floor(((i + 1) * m) / n), lo + 1));
    return slice.reduce((best, w) => (w[1] < best[1] ? w : best));
  });
}

/** Python's round(): halves to even. */
const pyRound = (x: number) => {
  const f = Math.floor(x);
  const d = x - f;
  return d > 0.5 || (d === 0.5 && f % 2 === 1) ? f + 1 : f;
};

/** chart_history.run: {from, to, points (null between stints), weeks (each point's week after `from`)}. */
export function chartRun(raw: Week[], points = POINTS) {
  const weeks = sortedWeeks(raw);
  if (!weeks.length) return null;
  const parts = stints(weeks);
  const total = parts.reduce((n, p) => n + p.length, 0);
  const room = Math.max(points - (parts.length - 1), parts.length);
  const out: ([number, number] | null)[] = [];
  for (const p of parts) {
    if (out.length) out.push(null);
    out.push(...(total > room ? shrink(p, Math.max(1, pyRound((p.length * room) / total))) : p));
  }
  return {
    from: weeks[0].week,
    to: weeks[weeks.length - 1].week,
    points: out.map((w) => (w ? w[1] : null)),
    weeks: out.map((w) => (w ? w[0] : null)),
  };
}

/** One position per week (the best), the week Billboard skipped dropped, oldest first. */
export function sortedWeeks(raw: Week[]): Week[] {
  const best = new Map<string, number>();
  for (const w of raw) {
    if (w.week === MISSING_WEEK) continue;
    best.set(w.week, Math.min(best.get(w.week) ?? Infinity, w.rank));
  }
  return [...best].map(([week, rank]) => ({ week, rank })).sort((a, b) => a.week.localeCompare(b.week));
}

/** extra_stats: weeks at #1 and in the top 10, first and last chart week; plus peak and week counts. */
export function chartStats(raw: Week[]) {
  const weeks = sortedWeeks(raw);
  if (!weeks.length) return null;
  return {
    peak: Math.min(...weeks.map((w) => w.rank)),
    weeks_charted: weeks.length,
    weeks_top100: weeks.filter((w) => w.rank <= 100).length,
    stats: {
      weeks_at_1: weeks.filter((w) => w.rank === 1).length,
      weeks_top10: weeks.filter((w) => w.rank <= 10).length,
      first: weeks[0].week,
      last: weeks[weeks.length - 1].week,
    },
  };
}
