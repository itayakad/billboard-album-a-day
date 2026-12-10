import { useMemo, useState } from "react";
import type { Movie } from "../types";
import { filterMovies, type MovieSort } from "../lib/movies";
import { Sheet } from "./Sheet";

const SORT_LABEL: Record<MovieSort, string> = { rank: "Rank", title: "Title", director: "Director", year: "Year" };
const PAGE = 60;

/** All Movies: the movie catalogue, like All Albums — search, sort, and open any movie's page. */
export function MovieCatalog({
  movies,
  community = [],
  onOpen,
  onSuggest,
}: {
  movies: Movie[];
  /** Pages built from listeners' picks: listed after the ranked movies. */
  community?: Movie[];
  onOpen: (movieId: string) => void;
  /** "Can't find your movie? Suggest one" at the end of the list (with the search text). */
  onSuggest?: (query: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<MovieSort>("rank");
  const [shown, setShown] = useState(PAGE);
  const [sorting, setSorting] = useState(false);
  const hits = useMemo(() => filterMovies(movies, query, sort), [movies, query, sort]);
  const extra = useMemo(() => filterMovies(community, query, "title"), [community, query]);

  return (
    <div className="catalog">
      <div className="catalog-controls">
        <input
          className="catalog-search"
          type="search"
          placeholder="Search movies or directors"
          aria-label="Search movies"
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

      <div className="catalog-scroll">
        {hits.length === 0 ? (
          <p className="muted">No movies match “{query}”.</p>
        ) : (
          <ul className="catalog-list">
            {hits.slice(0, shown).map((m) => (
              <li key={m.id}>
                <button className="catalog-row movie-row" onClick={() => onOpen(m.id)}>
                  {m.poster ? (
                    <img src={m.poster.replace("/w500/", "/w92/")} alt="" loading="lazy" />
                  ) : (
                    <span className="catalog-noart" aria-hidden="true" />
                  )}
                  <span className="catalog-text">
                    <span className="catalog-title">{m.title}</span>
                    <span className="catalog-meta">
                      {m.director ? `${m.director} · ` : ""}
                      {m.year}
                    </span>
                  </span>
                  <span className="catalog-side">
                    {m.rank != null && <span className="catalog-rank">#{m.rank}</span>}
                  </span>
                </button>
              </li>
            ))}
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
              {extra.map((m) => (
                <li key={m.id}>
                  <button className="catalog-row movie-row" onClick={() => onOpen(m.id)}>
                    {m.poster ? (
                      <img src={m.poster.replace("/w500/", "/w92/")} alt="" loading="lazy" />
                    ) : (
                      <span className="catalog-noart" aria-hidden="true" />
                    )}
                    <span className="catalog-text">
                      <span className="catalog-title">{m.title}</span>
                      <span className="catalog-meta">
                        {m.director ? `${m.director} · ` : ""}
                        {m.year}
                      </span>
                    </span>
                    <span className="catalog-side">
                      {m.rank ? <span className="catalog-rank">#{m.rank.toLocaleString()}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {onSuggest && shown >= hits.length && (
          <button className="catalog-suggest" onClick={() => onSuggest(query)}>
            Can't find your movie? <strong>Suggest one</strong>
          </button>
        )}
      </div>

      {sorting && (
        <Sheet title="Sort All Movies" onClose={() => setSorting(false)}>
          <div className="sort-list">
            {(Object.keys(SORT_LABEL) as MovieSort[]).map((k) => (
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
