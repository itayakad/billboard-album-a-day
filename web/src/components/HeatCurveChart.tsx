import { useMemo } from "react";
import { heatColor } from "../lib/heat";
import { heatCurve, niceMax, tempTicks } from "../lib/heatCurve";
import { formatTemp, useUnit } from "../lib/units";
import type { BackdropId } from "../types";
import { EditBackdropButton } from "./EditBackdropButton";

const W = 400;
const H = 240;
const PAD = { left: 20, right: 20, top: 16, bottom: 30 };
const PW = W - PAD.left - PAD.right;
const PH = H - PAD.top - PAD.bottom;
const x = (heat: number) => PAD.left + (heat / 100) * PW;
const GRADIENT_STOPS = [0, 25, 40, 55, 75, 100];

/** Sits on the backdrop's sky (no mountains) when `backdrop` is given. How the user's ratings spread over the heat scale, as a smooth curve, with their average in the title. */
export function HeatCurveChart({
  heats,
  backdrop,
  onEditBackdrop,
}: {
  heats: number[];
  backdrop?: BackdropId;
  /** Shows the backdrop pencil at the end of the heading. */
  onEditBackdrop?: () => void;
}) {
  const unit = useUnit();
  const curve = useMemo(() => heatCurve(heats), [heats]);
  const top = niceMax(Math.max(...curve.map((p) => p.albums), 0.1));
  const y = (albums: number) => PAD.top + PH - (albums / top) * PH;
  const avg = heats.length ? Math.round(heats.reduce((s, h) => s + h, 0) / heats.length) : null;

  // Lift the curve by half its stroke plus half the baseline so its bottom edge rests on the axis.
  const lift = 3.5;
  const line = curve
    .map((p, i) => `${i ? "L" : "M"}${x(p.heat).toFixed(1)} ${(y(p.albums) - lift).toFixed(1)}`)
    .join("");
  const area = `${line}L${x(100)} ${y(0)}L${x(0)} ${y(0)}Z`;

  return (
    <figure className={`heat-curve${backdrop ? ` sky sky-${backdrop}` : ""}`} aria-label="Your temperatures">
      <h2 className="col-title hero-title">Average Rating: {avg === null ? "–" : formatTemp(avg, unit)}</h2>
      {onEditBackdrop && <EditBackdropButton onClick={onEditBackdrop} />}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          avg === null
            ? "No ratings yet"
            : `Curve of ${heats.length} ratings by temperature, averaging ${formatTemp(avg, unit)}`
        }
      >
        <defs>
          <linearGradient id="heat-curve-grad" x1={x(0)} x2={x(100)} y1="0" y2="0" gradientUnits="userSpaceOnUse">
            {GRADIENT_STOPS.map((h) => (
              <stop key={h} offset={`${h}%`} stopColor={heatColor(h)} />
            ))}
          </linearGradient>
        </defs>

        <line className="hc-grid" x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} />
        {tempTicks(unit).map((t) => (
          <text key={t.label} className="hc-axis" x={x(t.heat)} y={H - 10} textAnchor="middle">
            {t.label}
          </text>
        ))}

        {heats.length > 0 && (
          <>
            <path d={area} className="hc-area" fill="url(#heat-curve-grad)" opacity="0.9" />
            <path d={line} fill="none" stroke="url(#heat-curve-grad)" strokeWidth="5" strokeLinejoin="round" />
          </>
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
