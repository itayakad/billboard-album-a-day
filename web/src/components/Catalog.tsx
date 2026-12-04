import { useMemo, useState } from "react";
import type { Album, AppState } from "../types";
import { discovered, rated, searchCatalog, type CatalogSort } from "../lib/collection";
import { HeatChip } from "./HeatSlider";

const SORT_LABEL: Record<CatalogSort, string> = { rank: "Rank", title: "Title", artist: "Artist", year: "Year" };
const PAGE = 60;

/** The full catalogue: search, sort, and open any album's page. */
export function Catalog({
  albums,
  state,
  byId,
  todayDate,
  onOpen,
}: {
  albums: Album[];
  state: AppState;
  byId: Map<string, Album>;
  todayDate: string;
  onOpen: (albumId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<CatalogSort>("rank");
  const [shown, setShown] = useState(PAGE);
  // Seen albums (Discovered) overlaid with every rating, including ones given from this screen.
  const mine = useMemo(
    () =>
      new Map([...discovered(state, byId, todayDate), ...rated(state, byId, todayDate)].map((d) => [d.album.id, d])),
    [state, byId, todayDate],
  );
  const hits = useMemo(() => searchCatalog(albums, query, sort), [albums, query, sort]);

  return (
    <div className="catalog">
      <div className="catalog-controls">
        <input
          className="catalog-search"
          type="search"
          placeholder="Search albums, artists, genres, years"
          aria-label="Search albums"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(PAGE);
          }}
        />
        <div className="catalog-sorts" role="group" aria-label="Sort by">
          {(Object.keys(SORT_LABEL) as CatalogSort[]).map((k) => (
            <button
              key={k}
              className={k === sort ? "selected" : ""}
              aria-pressed={k === sort}
              onClick={() => {
                setSort(k);
                setShown(PAGE);
              }}
            >
              {SORT_LABEL[k]}
            </button>
          ))}
        </div>
        <p className="catalog-count muted small">
          {hits.length.toLocaleString()} {hits.length === 1 ? "album" : "albums"} · {mine.size} yours
        </p>
      </div>

      {hits.length === 0 ? (
        <p className="muted">No albums match “{query}”.</p>
      ) : (
        <ul className="catalog-list">
          {hits.slice(0, shown).map((a) => {
            const d = mine.get(a.id);
            return (
              <li key={a.id}>
                <button className="catalog-row" onClick={() => onOpen(a.id)}>
                  {a.artwork ? (
                    <img src={a.artwork.replace("600x600", "100x100")} alt="" loading="lazy" />
                  ) : (
                    <span className="catalog-noart" aria-hidden="true" />
                  )}
                  <span className="catalog-text">
                    <span className="catalog-title">{a.title}</span>
                    <span className="catalog-meta">
                      {a.performer} · {a.releaseYear}
                    </span>
                  </span>
                  <span className="catalog-side">
                    <span className="catalog-rank">#{a.rank}</span>
                    {d?.heat !== undefined ? (
                      <HeatChip heat={d.heat} />
                    ) : (
                      d && <span className="catalog-found">Discovered</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {shown < hits.length && (
        <button className="catalog-more" onClick={() => setShown((n) => n + PAGE * 2)}>
          Show more
        </button>
      )}
    </div>
  );
}
