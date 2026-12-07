import { EPOCH } from "./schedule";

/** "Dec 6th" */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function monthDay(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  const suffix = d % 100 >= 11 && d % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][d % 10] ?? "th");
  return `${MONTHS[m - 1]} ${d}${suffix}`;
}

/** "December 2026" */
export function monthTitle(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** Months ("YYYY-MM") from the app's first day through `today`'s month. */
export function months(today: string): string[] {
  const out: string[] = [];
  let [y, m] = EPOCH.split("-").map(Number);
  const [ty, tm] = today.split("-").map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) [y, m] = [y + 1, 1];
  }
  return out;
}

/** A month's grid, Sunday first: null pads the first week, then each date "YYYY-MM-DD". */
export function monthGrid(ym: string): (string | null)[] {
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  return [
    ...Array<null>(first).fill(null),
    ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`),
  ];
}

/** Can this day be opened: from the app's first day through today. */
export const openable = (date: string, today: string) => date >= EPOCH && date <= today;
