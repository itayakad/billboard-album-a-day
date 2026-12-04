import { useLayoutEffect, useRef, useState } from "react";

import { dateVariants } from "../lib/schedule";

/** The longest date format that fits on one line: full, then abbreviated month, then abbreviated weekday. */
export function FitDate({ date }: { date: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const variants = dateVariants(date);
  const [i, setI] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    const m = measure.current;
    if (!el || !m || typeof ResizeObserver === "undefined") return;
    // Every variant is laid out invisibly; pick the first whose width fits the space the date has.
    const fit = () => {
      const widths = [...m.children].map((c) => c.getBoundingClientRect().width);
      const idx = widths.findIndex((w) => w <= el.clientWidth + 0.5);
      setI(idx < 0 ? widths.length - 1 : idx);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [date]);

  return (
    <span className="date" ref={ref} title={variants[0]}>
      {variants[i] ?? variants[0]}
      <span className="date-measure" ref={measure} aria-hidden="true">
        {variants.map((v) => (
          <span key={v}>{v}</span>
        ))}
      </span>
    </span>
  );
}
