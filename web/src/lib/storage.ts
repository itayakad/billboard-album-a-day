import type { AppState } from "../types";

const KEY = "albumADay.v2";

export const emptyState = (): AppState => ({ version: 2, days: {} });

export function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? JSON.parse(raw) : null;
    if (s?.version !== 2 || !s.days) return emptyState();
    // migrate old 1-5 star ratings to heat
    for (const e of Object.values(s.days) as { stars?: number; heat?: number }[]) {
      if (e.stars && e.heat === undefined) e.heat = (e.stars - 1) * 25;
      delete e.stars;
    }
    return s as AppState;
  } catch {
    return emptyState();
  }
}

export function save(s: AppState) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function exportJson(s: AppState) {
  const blob = new Blob([JSON.stringify(s, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `album-a-day-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function importJson(file: File): Promise<AppState> {
  const s = JSON.parse(await file.text());
  if (s?.version !== 2 || typeof s.days !== "object") throw new Error("Not an Album a Day backup file");
  return s as AppState;
}
