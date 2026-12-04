import { useMemo, useState, type PointerEvent } from "react";
import { heatColor } from "../lib/heat";
import { heatCurve, niceMax, tempTicks } from "../lib/heatCurve";
import { formatTemp, useUnit } from "../lib/units";

const W = 400;
const H = 240;
const PAD = { left: 34, right: 14, top: 52, bottom: 30 };
const PW = W - PAD.left - PAD.right;
const PH = H - PAD.top - PAD.bottom;
const x = (heat: number) => PAD.left + (heat / 100) * PW;
const GRADIENT_STOPS = [0, 25, 40, 55, 75, 100];

/** How many albums the user rated at each temperature, as a smooth curve over the heat scale. */
export function HeatCurveChart({ heats }: { heats: number[] }) {
  const unit = useUnit();
  const [hover, setHover] = useState<number | null>(null);
  const curve = useMemo(() => heatCurve(heats), [heats]);
  const top = niceMax(Math.max(...curve.map((p) => p.albums), 0.1));
  const y = (albums: number) => PAD.top + PH - (albums / top) * PH;
  const avg = heats.length ? Math.round(heats.reduce((s, h) => s + h, 0) / heats.length) : null;

  const line = curve.map((p, i) => `${i ? "L" : "M"}${x(p.heat).toFixed(1)} ${y(p.albums).toFixed(1)}`).join("");
  const area = `${line}L${x(100)} ${y(0)}L${x(0)} ${y(0)}Z`;
  const yTicks = [0, top / 2, top];

  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const heat = Math.round((((e.clientX - box.left) / box.width) * W - PAD.left) / (PW / 100));
    setHover(heat >= 0 && heat <= 100 ? heat : null);
  };
  const hp = hover === null ? null : curve[hover];
  const fmt = (n: number) => (n < 10 ? n.toFixed(1).replace(/\.0$/, "") : String(Math.round(n)));

  return (
    <figure className="heat-curve" aria-label="Your temperatures">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          avg === null
            ? "No ratings yet"
            : `Curve of ${heats.length} ratings by temperature, averaging ${formatTemp(avg, unit)}`
        }
        onPointerDown={onPointer}
        onPointerMove={(e) => e.buttons && onPointer(e)}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="heat-curve-grad" x1={x(0)} x2={x(100)} y1="0" y2="0" gradientUnits="userSpaceOnUse">
            {GRADIENT_STOPS.map((h) => (
              <stop key={h} offset={`${h}%`} stopColor={heatColor(h)} />
            ))}
          </linearGradient>
        </defs>
        <text className="hc-title" x={PAD.left - 22} y="22">
          Your Temperatures
        </text>
        <text className="hc-sub" x={PAD.left - 22} y="40">
          {hp && heats.length > 0
            ? `≈${fmt(hp.albums)} albums around ${formatTemp(hp.heat, unit)}`
            : `${heats.length} rated${avg !== null ? ` · avg ${formatTemp(avg, unit)}` : ""}`}
        </text>

        {yTicks.map((t) => (
          <g key={t}>
            <line className="hc-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="hc-axis" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
              {fmt(t)}
            </text>
          </g>
        ))}
        {tempTicks(unit).map((t) => (
          <text key={t.label} className="hc-axis" x={x(t.heat)} y={H - 10} textAnchor="middle">
            {t.label}
          </text>
        ))}

        {heats.length > 0 && (
          <>
            <path d={area} fill="url(#heat-curve-grad)" opacity="0.28" />
            <path d={line} fill="none" stroke="url(#heat-curve-grad)" strokeWidth="2.5" strokeLinejoin="round" />
          </>
        )}
        {avg !== null && (
          <g className="hc-avg">
            <line x1={x(avg)} x2={x(avg)} y1={PAD.top} y2={y(0)} />
            <text x={x(avg) + 4} y={PAD.top + 10}>
              avg
            </text>
          </g>
        )}
        {hp && heats.length > 0 && (
          <g className="hc-hover">
            <line x1={x(hp.heat)} x2={x(hp.heat)} y1={PAD.top} y2={y(0)} />
            <circle cx={x(hp.heat)} cy={y(hp.albums)} r="5" fill={heatColor(hp.heat)} />
          </g>
        )}
        {heats.length < 2 && (
          <text className="hc-empty" x={PAD.left + PW / 2} y={PAD.top + PH / 2} textAnchor="middle">
            Rate a few albums to see your curve
          </text>
        )}
      </svg>
    </figure>
  );
}
