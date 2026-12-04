import type { TempUnit } from "./units";

export interface CurvePoint {
  heat: number; // 0-100
  albums: number; // smoothed number of albums rated within ±5 heat of this point (a 10° window)
}

/**
 * A smooth curve of how many albums the user rated at each temperature: a kernel density estimate of the
 * ratings, scaled so the height reads as "albums per 10°". Peaks where most of their ratings sit.
 */
export function heatCurve(heats: number[], step = 1, bandwidth = 6): CurvePoint[] {
  const out: CurvePoint[] = [];
  const norm = 1 / (bandwidth * Math.sqrt(2 * Math.PI));
  for (let h = 0; h <= 100; h += step) {
    let density = 0;
    for (const x of heats) density += norm * Math.exp(-0.5 * ((h - x) / bandwidth) ** 2);
    out.push({ heat: h, albums: density * 10 });
  }
  return out;
}

/** Heat values for round temperatures on the x axis: 20°, 40°… °F or 0°, 10°… °C. */
export function tempTicks(unit: TempUnit): { heat: number; label: string }[] {
  const temps = unit === "F" ? [20, 40, 60, 80, 100] : [0, 10, 20, 30, 40];
  return temps.map((t) => ({ heat: unit === "F" ? t - 15 : (t + 10) / 0.6, label: `${t}°` }));
}

/** A "nice" top for the y axis (1, 2, 3, 5, 10, 15, 20…) at or above the curve's peak. */
export function niceMax(peak: number): number {
  const steps = [1, 2, 3, 5, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 1000];
  return steps.find((s) => s >= peak) ?? Math.ceil(peak / 500) * 500;
}
