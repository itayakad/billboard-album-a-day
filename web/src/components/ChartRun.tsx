import { useId } from "react";
import { heatColor } from "../lib/heat";
import { best, pathOf, runs } from "../lib/sparkline";
import type { ChartRun as Run } from "../types";

const monthYear = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

const W = 300;
const H = 100;

/**
 * The album's Billboard 200 run, drawn like the Collection's temperature curve: a thick line in the heat
 * gradient (hot near #1, cold near #200) over a soft fill, labels in the stats tiles' style.
 */
export function ChartRun({ run }: { run: Run }) {
  const id = useId().replace(/:/g, "");
  const lines = runs(run.points, W, H);
  const top = best(run.points);
  const topPt = top ? lines.flat().find((p) => p.rank === top.rank) : undefined;
  const from = run.from.slice(0, 4);
  const to = run.to.slice(0, 4);

  return (
    <figure className="chart-run">
      <dl className="chart-run-head">
        <div>
          <dt>Chart Run</dt>
          <dd>{from === to ? from : `${from}–${to}`}</dd>
        </div>
      </dl>
      <div className="chart-run-plot">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Billboard 200 positions from ${from} to ${to}, peaking at #${top?.rank}`}
        >
          <defs>
            <linearGradient id={`${id}-line`} x1="0" x2="0" y1="0" y2={H} gradientUnits="userSpaceOnUse">
              {[100, 75, 55, 40, 25, 0].map((h, i) => (
                <stop key={h} offset={`${i * 20}%`} stopColor={heatColor(h)} />
              ))}
            </linearGradient>
            <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={heatColor(85)} stopOpacity="0.35" />
              <stop offset="100%" stopColor={heatColor(15)} stopOpacity="0" />
            </linearGradient>
          </defs>
          {lines.map((l, i) =>
            l.length > 1 ? (
              <g key={i}>
                <path
                  d={`${pathOf(l)}L${l[l.length - 1].x.toFixed(1)},${H}L${l[0].x.toFixed(1)},${H}Z`}
                  fill={`url(#${id}-fill)`}
                  className="chart-run-area"
                />
                <path d={pathOf(l)} stroke={`url(#${id}-line)`} className="chart-run-line" />
              </g>
            ) : (
              <path
                key={i}
                d={`M${l[0].x.toFixed(1)},${l[0].y.toFixed(1)}h0.01`}
                stroke={`url(#${id}-line)`}
                className="chart-run-line chart-run-dot"
              />
            ),
          )}
        </svg>
        {topPt && (
          <span
            className="chart-run-peak"
            style={{ left: `${(topPt.x / W) * 100}%`, top: `${(topPt.y / H) * 100}%` }}
            aria-hidden="true"
          />
        )}
      </div>
      <p className="chart-run-dates" aria-hidden="true">
        <span>{monthYear(run.from)}</span>
        <span>{monthYear(run.to)}</span>
      </p>
    </figure>
  );
}
