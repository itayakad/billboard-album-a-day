import { useMemo, useState } from "react";
import { PROVIDERS, type Album, type AppState, type Provider } from "../types";
import { discovered, searchCatalog, type CatalogSort } from "../lib/collection";
import { HeatChip } from "./HeatSlider";

const SORT_LABEL: Record<CatalogSort, string> = { rank: "Rank", title: "Title", artist: "Artist", year: "Year" };
const PAGE = 60;

/** The full catalogue: search, sort, and open any album in the user's music app. */
export function Catalog({
  albums,
  state,
  byId,
  todayDate,
  provider,
}: {
  albums: Album[];
  state: AppState;
  byId: Map<string, Album>;
  todayDate: string;
  provider: Provider;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<CatalogSort>("rank");
  const [shown, setShown] = useState(PAGE);
  const mine = useMemo(
    () => new Map(discovered(state, byId, todayDate).map((d) => [d.album.id, d])),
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
          {hits.length.toLocaleString()} {hits.length === 1 ? "album" : "albums"} · {mine.size} discovered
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
                <a className="catalog-row" href={PROVIDERS[provider].url(a)} target="_blank" rel="noreferrer">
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
                </a>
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
