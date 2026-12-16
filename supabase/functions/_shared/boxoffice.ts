// A movie's weekend box office run for the build-item Edge Function, from its movie_weeks rows: a port of
// scripts/movie_chart_history.run (the same run the catalogue's movies get), tested from the app's Vitest suite
// (web/src/lib/boxOffice.test.ts). The movie version of chartRun in chart.ts.

/** Ranks plotted (movie_chart_history.DEPTH, web/src/lib/sparkline.ts MOVIE_MAX_RANK). */
export const DEPTH = 50;
/** Mojo files a re-release under the original release, so the run ends before the first gap of more than this
 * many weekends (movie_chart_history.GAP_WEEKS). */
export const GAP_WEEKS = 8;

export interface MovieWeek {
  week: string; // the weekend's Friday, YYYY-MM-DD
  rank: number;
}

export interface BoxOfficeRun {
  from: string;
  to: string;
  points: (number | null)[];
  weeks: (number | null)[];
}

const DAY = 86400000;
const time = (d: string) => Date.parse(`${d}T12:00:00Z`);

/** First to last weekend in the top `depth`, a null for each weekend between them below it or missing; it ends
 * before the first gap of more than GAP_WEEKS weekends (a later re-release). */
export function movieRun(weeks: MovieWeek[], depth = DEPTH): BoxOfficeRun | null {
  const top = new Map(weeks.filter((w) => w.rank <= depth).map((w) => [time(w.week), w.rank]));
  if (!top.size) return null;
  const days = [...top.keys()].sort((a, b) => a - b);
  const lo = days[0];
  let hi = lo;
  for (const d of days.slice(1)) {
    if (Math.round((d - hi) / (7 * DAY)) > GAP_WEEKS) break;
    hi = d;
  }
  const n = Math.round((hi - lo) / (7 * DAY)) + 1;
  const points = Array.from({ length: n }, (_, i) => top.get(lo + i * 7 * DAY) ?? null);
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  return {
    from: iso(lo),
    to: iso(hi),
    points,
    weeks: points.map((p, i) => (p == null ? null : i)),
  };
}
