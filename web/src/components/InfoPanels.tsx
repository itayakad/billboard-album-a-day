import { useEffect, useRef, useState } from "react";

type Extra = Record<string, { weeks_at_1: number; weeks_top10: number }>;
let extraCache: Promise<Extra> | null = null;
const loadExtra = () => (extraCache ??= fetch("./extra_stats.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
import type { Album } from "../types";

/** Swipeable panels: chart stats, then the daily AI blurb (if there is one). */
export function InfoPanels({ album, blurb }: { album: Album; blurb?: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const pages = blurb ? 2 : 1;
  const [extra, setExtra] = useState<Extra>({});
  useEffect(() => { loadExtra().then(setExtra); }, []);
  const x = extra[album.id];

  const GAP = 16; // keep in sync with .panels gap in styles.css
  const go = (i: number) => ref.current?.scrollTo({ left: i * (ref.current.clientWidth + GAP), behavior: "smooth" });

  return (
    <div className="panels-wrap">
      <div
        className="panels"
        ref={ref}
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth + GAP)))}
      >
        <section className="panel" aria-label="Chart stats">
          <dl className="stats">
            <div><dt>All-Time Rank</dt><dd>#{album.rank}</dd></div>
            <div><dt>Peak</dt><dd>#{album.peak}</dd></div>
            <div><dt>Weeks Charted</dt><dd>{album.weeks_charted}</dd></div>
            <div><dt>Weeks Top 100</dt><dd>{album.weeks_top100}</dd></div>
            <div><dt>Weeks Top 10</dt><dd>{x ? x.weeks_top10 : "–"}</dd></div>
            <div><dt>Weeks at #1</dt><dd>{x ? x.weeks_at_1 : "–"}</dd></div>
          </dl>
        </section>
        {blurb && (
          <section className="panel blurb-panel" aria-label="About this album">
            <p className="blurb">{blurb}</p>
          </section>
        )}
      </div>
      {pages > 1 && (
        <div className="dots" role="tablist">
          {["Stats", "About"].map((label, i) => (
            <button key={label} role="tab" aria-selected={page === i} aria-label={label} className={page === i ? "dot on" : "dot"} onClick={() => go(i)} />
          ))}
        </div>
      )}
    </div>
  );
}
