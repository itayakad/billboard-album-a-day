import type { Album, AppState } from "../types";

const KEY = "albumADay.v1";

export function load(): AppState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AppState) : null;
  } catch {
    return null;
  }
}

export function save(s: AppState) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function clear() {
  localStorage.removeItem(KEY);
}

/** Make sure the saved order covers exactly the current album list (handles a rebuilt albums.json). */
export function reconcile(s: AppState, albums: Album[]): AppState {
  const ids = new Set(albums.map((a) => a.id));
  const kept = s.order.filter((id) => ids.has(id));
  const missing = albums.map((a) => a.id).filter((id) => !kept.includes(id));
  return { ...s, order: [...kept, ...missing], queueIndex: Math.min(s.queueIndex, kept.length + missing.length - 1) };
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
  if (s?.version !== 1 || !Array.isArray(s.order) || typeof s.ratings !== "object") {
    throw new Error("Not an Album-a-Day backup file");
  }
  return s as AppState;
}
