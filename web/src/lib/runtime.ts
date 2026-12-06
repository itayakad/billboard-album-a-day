/** Album length for the stats grid: "42 min", "1 hr 12 min", "2 hrs". */
export function formatRuntime(seconds: number): string {
  const total = Math.round(seconds / 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  const hrs = `${h} ${h === 1 ? "hr" : "hrs"}`;
  return m ? `${hrs} ${m} min` : hrs;
}
