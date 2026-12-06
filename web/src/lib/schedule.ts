import type { Album } from "../types";

/** Day 1. Everyone gets the same album on the same local calendar date. */
export const EPOCH = "2026-12-02";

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

/** Albums that can be an album of the day, in schedule order (excluded ones are skipped). */
export function dailyAlbums(albums: Album[]): Album[] {
  const daily = albums.filter((a) => !a.excluded);
  return daily.length ? daily : albums;
}

/** collection.json is already in a fixed shuffled order; cycle through the daily-eligible albums one per day. */
export function albumForDate(albums: Album[], date: string): Album {
  const daily = dailyAlbums(albums);
  const n = daily.length;
  const i = ((daysBetween(EPOCH, date) % n) + n) % n;
  return daily[i];
}

export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];

/** Longest to shortest: "Wednesday, September 29th", "Wednesday, Sept 29th", "Wed, Sept 29th". */
export function dateVariants(date: string): string[] {
  const d = new Date(`${date}T00:00:00`);
  const n = d.getDate();
  const day = n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
  const wd = d.toLocaleDateString("en-US", { weekday: "long" });
  const mo = d.toLocaleDateString("en-US", { month: "long" });
  const abbr = MONTH_ABBR[d.getMonth()];
  return [`${wd}, ${mo} ${day}`, `${wd}, ${abbr} ${day}`, `${wd.slice(0, 3)}, ${abbr} ${day}`];
}

/** "Wednesday, December 2nd" */
export const fullDate = (date: string) => dateVariants(date)[0];

export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
