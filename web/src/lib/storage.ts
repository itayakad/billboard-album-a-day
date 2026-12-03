import type { AppState } from "../types";

const KEY = "albumADay.v2";

export const emptyState = (): AppState => ({ version: 2, days: {} });

export function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? JSON.parse(raw) : null;
    return s?.version === 2 && s.days ? (s as AppState) : emptyState();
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
