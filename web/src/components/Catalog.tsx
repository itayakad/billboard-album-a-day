import { useMemo, useState } from "react";
import type { Album } from "../types";
import { searchCatalog, type CatalogSort } from "../lib/collection";
import { Sheet } from "./Sheet";

const SORT_LABEL: Record<CatalogSort, string> = { rank: "Rank", title: "Title", artist: "Artist", year: "Year" };
const PAGE = 60;

/** The full catalogue: search, sort, and open any album's page. */
export function Catalog({
  albums,
  community = [],
  onOpen,
  onSuggest,
}: {
  albums: Album[];
  /** Pages built from listeners' picks: listed after the ranked albums. */
  community?: Album[];
  onOpen: (albumId: string) => void;
  /** "Can't find your album? Suggest one" at the end of the list (with the search text). */
  onSuggest?: (query: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<CatalogSort>("rank");
  const [shown, setShown] = useState(PAGE);
  const [sorting, setSorting] = useState(false);
  const hits = useMemo(() => searchCatalog(albums, query, sort), [albums, query, sort]);
  const extra = useMemo(() => searchCatalog(community, query, "title"), [community, query]);

  return (
    <div className="catalog">
      <div className="catalog-controls">
        <input
          className="catalog-search"
          type="search"
          placeholder="Search albums or artists"
          aria-label="Search albums"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(PAGE);
          }}
        />
        <button
          className="icon-btn catalog-sort-btn"
          aria-label={`Sort: ${SORT_LABEL[sort]}`}
          onClick={() => setSorting(true)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" strokeLinecap="round" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
        </button>
      </div>

      {/* only the list scrolls, below the search row, so nothing passes behind the search bar */}
      <div className="catalog-scroll">
        {hits.length === 0 ? (
          <p className="muted">No albums match “{query}”.</p>
        ) : (
          <ul className="catalog-list">
            {hits.slice(0, shown).map((a) => {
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
        {shown >= hits.length && extra.length > 0 && (
          <>
            <h3 className="catalog-section">Suggested by listeners</h3>
            <ul className="catalog-list">
              {extra.map((a) => (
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
                      <span className="catalog-rank">{a.rank ? `#${a.rank.toLocaleString()}` : ""}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {onSuggest && shown >= hits.length && (
          <button className="catalog-suggest" onClick={() => onSuggest(query)}>
            Can't find your album? <strong>Suggest one</strong>
          </button>
        )}
      </div>

      {sorting && (
        <Sheet title="Sort All Albums" onClose={() => setSorting(false)}>
          <div className="sort-list">
            {(Object.keys(SORT_LABEL) as CatalogSort[]).map((k) => (
              <button
                key={k}
                className={k === sort ? "selected" : ""}
                aria-pressed={k === sort}
                onClick={() => {
                  setSort(k);
                  setShown(PAGE);
                  setSorting(false);
                }}
              >
                {SORT_LABEL[k]}
                {k === sort && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
