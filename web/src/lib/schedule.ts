import type { Album, AppState, OrderMode } from "../types";

/** Today's date (local) as YYYY-MM-DD. Dev override: ?date=YYYY-MM-DD */
export function today(): string {
  const override = new URLSearchParams(location.search).get("date");
  if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return override;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function orderIds(ids: number[], mode: OrderMode, seed: number, albums: Album[]): number[] {
  const rank = new Map(albums.map((a) => [a.id, a.rank]));
  const out = [...ids];
  if (mode === "shuffled") {
    const rnd = mulberry32(seed);
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
  } else {
    out.sort((a, b) => (rank.get(a)! - rank.get(b)!) * (mode === "best-first" ? 1 : -1));
  }
  return out;
}

export function initState(albums: Album[]): AppState {
  const seed = Math.floor(Math.random() * 2 ** 31);
  const t = today();
  return {
    version: 1,
    seed,
    mode: "shuffled",
    order: orderIds(albums.map((a) => a.id), "shuffled", seed, albums),
    startDate: t,
    queueIndex: 0,
    currentSince: t,
    ratings: {},
    skipped: {},
  };
}

export const isDone = (s: AppState, id: number) => id in s.ratings || id in s.skipped;

/** Advance at most one album per calendar day, and only once the current one is rated or skipped. */
export function advanceIfDue(s: AppState): AppState {
  const cur = s.order[s.queueIndex];
  if (cur === undefined || !isDone(s, cur)) return s;
  const t = today();
  if (t <= s.currentSince || s.queueIndex >= s.order.length - 1) return s;
  return { ...s, queueIndex: s.queueIndex + 1, currentSince: t };
}

/** Change order mode: keep history (everything up to and including current), reorder the rest. */
export function changeMode(s: AppState, mode: OrderMode, albums: Album[]): AppState {
  const head = s.order.slice(0, s.queueIndex + 1);
  const rest = orderIds(s.order.slice(s.queueIndex + 1), mode, s.seed, albums);
  return { ...s, mode, order: [...head, ...rest] };
}
