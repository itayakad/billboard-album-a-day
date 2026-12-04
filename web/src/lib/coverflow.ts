/**
 * Where a card sits `d` positions from the center (d is fractional while scrolling). Two cards show on each
 * side of the selected one: neighbors at 55% of a card width, second neighbors at 90%; further cards tuck
 * in behind them. Values between the knots are interpolated so swiping is smooth.
 */
const KNOTS: [d: number, x: number, scale: number, rotate: number][] = [
  [0, 0, 1, 0],
  [1, 0.55, 0.8, 48],
  [2, 0.9, 0.66, 56],
  [3, 1.08, 0.56, 60],
  [6, 1.2, 0.5, 60],
];

function at(d: number) {
  const a = Math.min(Math.abs(d), KNOTS[KNOTS.length - 1][0]);
  const i = Math.max(
    KNOTS.findIndex(([k]) => k >= a),
    1,
  );
  const [d0, x0, s0, r0] = KNOTS[i - 1];
  const [d1, x1, s1, r1] = KNOTS[i];
  const t = (a - d0) / (d1 - d0);
  return { x: x0 + (x1 - x0) * t, scale: s0 + (s1 - s0) * t, rotate: r0 + (r1 - r0) * t };
}

export function cardStyle(d: number) {
  const s = Math.sign(d);
  const { x, scale, rotate } = at(d);
  return {
    shift: s * x - d, // in card widths, relative to the card's natural (one card per slot) position
    scale,
    rotate: -s * rotate,
    z: 100 - Math.round(Math.abs(d) * 10),
    hidden: Math.abs(d) > 4,
  };
}
