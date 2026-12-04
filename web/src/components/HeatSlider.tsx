import { formatTemp, useUnit } from "../lib/units";
import { useState } from "react";
import { HEAT_GRADIENT, heatColor, tierFor } from "../lib/heat";

interface Props {
  value?: number;
  onChange: (heat: number) => void;
}

export function HeatSlider({ value, onChange }: Props) {
  const [dragging, setDragging] = useState(false);
  const rated = value !== undefined;
  const v = value ?? 50;
  const tier = tierFor(v);
  const color = heatColor(v);

  return (
    <div className={`heat ${rated ? "rated" : "unrated"} ${dragging ? "dragging" : ""}`}>
      <div className="heat-track-wrap">
        <span className="heat-end" aria-hidden="true">
          🥶
        </span>
        <div
          className="heat-rail"
          style={
            { "--track": HEAT_GRADIENT, "--thumb": rated ? color : "#666", "--pos": v / 100 } as React.CSSProperties
          }
        >
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={v}
            aria-label="How hot is this album?"
            aria-valuetext={rated ? `${tier.label}, ${v} degrees` : "Not rated"}
            onChange={(e) => onChange(+e.target.value)}
            onPointerDown={() => {
              setDragging(true);
              if (!rated) onChange(v);
            }}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
          />
          <span className="heat-thumb" aria-hidden="true">
            <span key={rated ? tier.label : "unrated"} className="heat-thumb-emoji">
              {rated ? tier.emoji : "🌡️"}
            </span>
          </span>
        </div>
        <span className="heat-end" aria-hidden="true">
          🥵
        </span>
      </div>
    </div>
  );
}

export function HeatChip({ heat }: { heat: number }) {
  const t = tierFor(heat);
  const unit = useUnit();
  return (
    <span className="heat-chip" style={{ color: heatColor(heat) }}>
      {t.emoji} {formatTemp(heat, unit)}
    </span>
  );
}
