import { createContext, useContext } from "react";

export type TempUnit = "F" | "C";

/** Default to Fahrenheit only where it's the everyday unit. */
export function defaultUnit(): TempUnit {
  const region = (navigator.language.split("-")[1] ?? "").toUpperCase();
  return ["US", "LR", "MM", "BS", "BZ", "KY", "PW", "FM", "MH"].includes(region) ? "F" : "C";
}

/** Heat is stored 0-100. Shown as 15°F-115°F, or -10°C-50°C (whole degrees). */
export function formatTemp(heat: number, unit: TempUnit): string {
  const h = Math.max(0, Math.min(100, heat));
  return unit === "F" ? `${Math.round(15 + h)}°F` : `${Math.round(-10 + h * 0.6)}°C`;
}

export const UnitContext = createContext<TempUnit>("F");
export const useUnit = () => useContext(UnitContext);
