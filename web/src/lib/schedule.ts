import type { Album } from "../types";

/** Day 1. Everyone gets the same album on the same local calendar date. */
export const EPOCH = "2026-12-03";

/** The user's local date as YYYY-MM-DD. Dev override: ?date=YYYY-MM-DD */
export function today(): string {
  const override = new URLSearchParams(location.search).get("date");
  if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return override;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Whole days between two YYYY-MM-DD dates (timezone-free: both parsed as UTC midnight). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Day number shown to the user, like "Wordle 1,234". */
export const dayNumber = (date: string) => daysBetween(EPOCH, date) + 1;

/** albums.json is already in a fixed shuffled order; cycle through it one per day. */
export function albumForDate(albums: Album[], date: string): Album {
  const n = albums.length;
  const i = ((daysBetween(EPOCH, date) % n) + n) % n;
  return albums[i];
}

export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
