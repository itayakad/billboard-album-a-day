/** Time between first and last chart week (inclusive of the last week): "40 yrs, 3 mo", "7 mo", "1 wk". */
export function chartTime(first: string, last: string): string {
  const a = new Date(`${first}T00:00:00`),
    b = new Date(`${last}T00:00:00`);
  b.setDate(b.getDate() + 7);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months--;
  const y = Math.floor(months / 12),
    m = months % 12;
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (y > 0) return m ? `${plural(y, "yr")}, ${m} mo` : plural(y, "yr");
  if (m > 0) return `${m} mo`;
  const weeks = Math.round((b.getTime() - a.getTime()) / 6048e5);
  return plural(weeks, "wk");
}
