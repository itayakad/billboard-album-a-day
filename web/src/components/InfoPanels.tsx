import { useEffect, useRef, useState } from "react";

import { chartTime } from "../lib/chart";
import { dataUrl } from "../lib/data";

type Extra = Record<string, { weeks_at_1: number; weeks_top10: number; first: string; last: string; tracks?: number }>;
type Songs = Record<string, string>;
let songsCache: Promise<Songs> | null = null;
const loadSongs = () =>
  (songsCache ??= fetch(dataUrl("top_songs.json"))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({})));
let extraCache: Promise<Extra> | null = null;
const loadExtra = () =>
  (extraCache ??= fetch(dataUrl("extra_stats.json"))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({})));
import type { Album } from "../types";

/**
 * Swipeable panels: chart stats, then the daily AI blurb (if there is one). `blurbPlaceholder` shows in the
 * second panel when there is no blurb (e.g. an album opened from All Albums that hasn't been a daily pick yet).
 */
export function InfoPanels({
  album,
  blurb,
  source,
  blurbPlaceholder,
}: {
  album: Album;
  blurb?: string | null;
  source?: string | null;
  blurbPlaceholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const pages = blurb || blurbPlaceholder ? 2 : 1;
  const [extra, setExtra] = useState<Extra>({});
  useEffect(() => {
    loadExtra().then(setExtra);
  }, []);
  const [songs, setSongs] = useState<Songs>({});
  useEffect(() => {
    loadSongs().then(setSongs);
  }, []);
  const song = songs[album.id];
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
            <div>
              <dt>Model Rank</dt>
              <dd>#{album.rank}</dd>
            </div>
            <div>
              <dt>Peak</dt>
              <dd>#{album.peak}</dd>
            </div>
            <div>
              <dt>Tracks</dt>
              <dd>{x?.tracks ?? "–"}</dd>
            </div>
            <div>
              <dt>Time on Chart</dt>
              <dd>{x ? chartTime(x.first, x.last) : "–"}</dd>
            </div>
            <div className="stat-genre">
              <dt>Genre</dt>
              <dd title={album.genre ?? undefined}>{album.genre ?? "–"}</dd>
            </div>
            <div className="stat-song">
              <dt>Most Popular Song</dt>
              <dd title={song}>{song ?? "–"}</dd>
            </div>
          </dl>
        </section>
        {blurb && (
          <section className="panel blurb-panel" aria-label="About this album">
            <p className="blurb">{blurb}</p>
            {source && (
              <a className="learn-more" href={source} target="_blank" rel="noopener noreferrer">
                Learn More
              </a>
            )}
          </section>
        )}
        {!blurb && blurbPlaceholder && (
          <section className="panel blurb-panel blurb-placeholder" aria-label="About this album">
            <p className="blurb">{blurbPlaceholder}</p>
          </section>
        )}
      </div>
      {pages > 1 && (
        <div className="dots" role="tablist">
          {["Stats", "About"].map((label, i) => (
            <button
              key={label}
              role="tab"
              aria-selected={page === i}
              aria-label={label}
              className={page === i ? "dot on" : "dot"}
              onClick={() => go(i)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
