/** Heat rating: 0 (ice cold) → 100 (scorching). Shown as degrees. */
export interface Tier {
  min: number;
  label: string;
  emoji: string;
}

export const TIERS: Tier[] = [
  { min: 0, label: "Ice cold", emoji: "🥶" },
  { min: 20, label: "Chilly", emoji: "❄️" },
  { min: 40, label: "Lukewarm", emoji: "😐" },
  { min: 60, label: "Warm", emoji: "☀️" },
  { min: 80, label: "Hot", emoji: "🔥" },
  { min: 95, label: "Scorching", emoji: "🌋" },
];

export const tierFor = (heat: number) => [...TIERS].reverse().find((t) => heat >= t.min)!;

const STOPS: [number, [number, number, number]][] = [
  [0, [64, 156, 255]], // icy blue
  [40, [150, 190, 230]], // pale
  [55, [235, 225, 200]], // neutral
  [75, [255, 150, 40]], // orange
  [100, [255, 45, 45]], // red
];

export function heatColor(heat: number): string {
  const h = Math.max(0, Math.min(100, heat));
  for (let i = 1; i < STOPS.length; i++) {
    const [x1, c1] = STOPS[i];
    const [x0, c0] = STOPS[i - 1];
    if (h <= x1) {
      const t = (h - x0) / (x1 - x0);
      const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * t));
      return `rgb(${c.join(",")})`;
    }
  }
  return "rgb(255,45,45)";
}

export const HEAT_GRADIENT = `linear-gradient(90deg, ${STOPS.map(([x, c]) => `rgb(${c.join(",")}) ${x}%`).join(", ")})`;
