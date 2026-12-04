/** Card offset/tilt for a card `d` positions from the center (d may be fractional while scrolling). */
export function cardStyle(d: number) {
  const a = Math.min(Math.abs(d), 1);
  const s = Math.sign(d);
  // Neighbors sit 62% of a card away; cards further out stack 9% apart behind them.
  const x = s * (a * 0.62 + Math.max(Math.abs(d) - 1, 0) * 0.09);
  return {
    shift: x - d, // in card widths, relative to the card's natural (one card per slot) position
    scale: 1 - a * 0.2,
    rotate: -s * a * 55,
    z: 100 - Math.round(Math.abs(d) * 10),
    hidden: Math.abs(d) > 6,
  };
}
