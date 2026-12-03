import { useEffect, useRef, useState } from "react";

import { heatColor, tierFor } from "../lib/heat";
import { formatTemp, useUnit } from "../lib/units";

type Extra = Record<string, { weeks_at_1: number; weeks_top10: number; first: string; last: string; tracks?: number }>;
/** Time between first and last chart week (inclusive of the last week): "40 yrs, 3 mo", "7 mo", "1 wk". */
function chartTime(first: string, last: string): string {
  const a = new Date(`${first}T00:00:00`), b = new Date(`${last}T00:00:00`);
  b.setDate(b.getDate() + 7);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months--;
  const y = Math.floor(months / 12), m = months % 12;
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (y > 0) return m ? `${plural(y, "yr")}, ${m} mo` : plural(y, "yr");
  if (m > 0) return `${m} mo`;
  const weeks = Math.round((b.getTime() - a.getTime()) / 6048e5);
  return plural(weeks, "wk");
}

// Placeholder until ratings are shared across users.
const AVG_TEMP = 60;
type Songs = Record<string, string>;
let songsCache: Promise<Songs> | null = null;
const loadSongs = () => (songsCache ??= fetch("./top_songs.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
let extraCache: Promise<Extra> | null = null;
const loadExtra = () => (extraCache ??= fetch("./extra_stats.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
import type { Album } from "../types";

/** Swipeable panels: chart stats, then the daily AI blurb (if there is one). */
export function InfoPanels({ album, blurb, source }: { album: Album; blurb?: string | null; source?: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const pages = blurb ? 2 : 1;
  const [extra, setExtra] = useState<Extra>({});
  useEffect(() => { loadExtra().then(setExtra); }, []);
  const [songs, setSongs] = useState<Songs>({});
  useEffect(() => { loadSongs().then(setSongs); }, []);
  const song = songs[album.id];
  const unit = useUnit();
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
            <div><dt>Model Rank</dt><dd>#{album.rank}</dd></div>
            <div><dt>Peak</dt><dd>#{album.peak}</dd></div>
            <div><dt>Tracks</dt><dd>{x?.tracks ?? "–"}</dd></div>
            <div><dt>Time on Chart</dt><dd>{x ? chartTime(x.first, x.last) : "–"}</dd></div>
            <div className="stat-song"><dt>Most Popular Song</dt><dd title={song}>{song ?? "–"}</dd></div>
            <div><dt>Average Temperature</dt><dd style={{ color: heatColor(AVG_TEMP) }}>{tierFor(AVG_TEMP).emoji} {formatTemp(AVG_TEMP, unit)}</dd></div>
          </dl>
        </section>
        {blurb && (
          <section className="panel blurb-panel" aria-label="About this album">
            <p className="blurb">{blurb}</p>
            {source && (
              <a className="learn-more" href={source} target="_blank" rel="noopener noreferrer">Learn More</a>
            )}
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
