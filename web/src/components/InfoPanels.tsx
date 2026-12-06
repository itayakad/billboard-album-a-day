import { useRef, useState } from "react";

import { chartTime } from "../lib/chart";
import type { Album } from "../types";

/**
 * Swipeable panels: chart stats, then the album's AI blurb (if it has one).
 */
export function InfoPanels({ album }: { album: Album }) {
  const { blurb, blurbSource: source, topSong: song, stats: x } = album;
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const pages = blurb ? 2 : 1;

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
