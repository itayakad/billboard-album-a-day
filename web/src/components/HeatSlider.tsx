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
      <div className="heat-readout" style={{ color: rated ? color : undefined }}>
        {rated ? (
          <>
            <span className="heat-emoji" key={tier.label}>{tier.emoji}</span>
            <span className="heat-label">{tier.label}</span>
            <span className="heat-deg">{v}°</span>
          </>
        ) : (
          <span className="heat-hint">Listened? Slide to rate it</span>
        )}
      </div>
      <div className="heat-track-wrap">
        <span className="heat-end" aria-hidden="true">🧊</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={v}
          aria-label="How hot is this album?"
          aria-valuetext={rated ? `${tier.label}, ${v} degrees` : "Not rated"}
          style={{ "--track": HEAT_GRADIENT, "--thumb": rated ? color : "#888" } as React.CSSProperties}
          onChange={(e) => onChange(+e.target.value)}
          onPointerDown={() => { setDragging(true); if (!rated) onChange(v); }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        />
        <span className="heat-end" aria-hidden="true">🔥</span>
      </div>
    </div>
  );
}

export function HeatChip({ heat }: { heat: number }) {
  const t = tierFor(heat);
  return (
    <span className="heat-chip" style={{ color: heatColor(heat) }}>
      {t.emoji} {heat}°
    </span>
  );
}
