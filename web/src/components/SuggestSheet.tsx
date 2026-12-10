import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MAX_NOTE,
  MAX_TITLE,
  alreadyHere,
  searchItunes,
  searchTmdb,
  submitSuggestion,
  type CatalogItem,
  type SearchHit,
  type Suggestion,
  type SuggestionKind,
} from "../lib/suggestions";
import { Sheet } from "./Sheet";

interface Props {
  kind: SuggestionKind;
  /** What the user had typed in the list's search box. */
  initialTitle?: string;
  /** Signed in with Google (guests are asked to sign in first). */
  signedIn: boolean;
  db: SupabaseClient | null;
  /** The albums or movies already in the app, to point at instead of taking a suggestion. */
  items?: CatalogItem[];
  /** Open an item that's already in the app. */
  onOpenExisting?: (id: string) => void;
  onSignIn: () => void;
  onClose: () => void;
  /** Build the picked item's page and open it (rejects with a BuildError reason on failure). */
  onBuild?: (hit: SearchHit) => Promise<void>;
  /** Wait before searching while typing (ms); tests pass 0. */
  debounceMs?: number;
}

/**
 * "Suggest an album/movie": search iTunes (albums) or TMDB (movies), pick the right one (or type it in if
 * it isn't there), add an optional note, send. Items already in the app say so and open instead.
 */
export function SuggestSheet({
  kind,
  initialTitle = "",
  signedIn,
  db,
  items = [],
  onOpenExisting,
  onSignIn,
  onClose,
  onBuild,
  debounceMs = 350,
}: Props) {
  const isAlbum = kind === "album";
  const [query, setQuery] = useState(initialTitle);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searchError, setSearchError] = useState(false);
  const [picked, setPicked] = useState<SearchHit | null>(null);
  const [manual, setManual] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [creator, setCreator] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [building, setBuilding] = useState<"idle" | "building" | "limit" | "failed">("idle");
  const build = async (h: SearchHit) => {
    if (!onBuild) return;
    setBuilding("building");
    try {
      await onBuild(h);
    } catch (e) {
      setBuilding((e as { reason?: string })?.reason === "limit" ? "limit" : "failed");
    }
  };

  // search as they type (debounced); the latest query wins
  useEffect(() => {
    if (!signedIn || manual || picked) return;
    const q = query.trim();
    if (!q) return;
    let live = true;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      const run = isAlbum ? searchItunes(q, ctrl.signal) : db ? searchTmdb(db, q) : Promise.resolve([]);
      run
        .then((h) => live && (setHits(h), setSearchError(false)))
        .catch(() => live && (setHits([]), setSearchError(true)));
    }, debounceMs);
    return () => {
      live = false;
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, signedIn, manual, picked, isAlbum, db, debounceMs]);

  const send = async (s: Suggestion) => {
    if (!db) return;
    setState("sending");
    try {
      await submitSuggestion(db, s);
      setState("sent");
    } catch {
      setState("error");
    }
  };

  const sendButton = (s: Suggestion | null) => (
    <>
      {state === "error" && <p className="suggest-error">Couldn't send that. Try again in a moment.</p>}
      <button
        className="all-albums-btn suggest-send"
        type="submit"
        disabled={!db || !s || state === "sending"}
        onClick={() => s && void send(s)}
      >
        {state === "sending" ? "Sending…" : "Suggest"}
      </button>
    </>
  );
  const noteField = (
    <label>
      <span>Anything else?</span>
      <textarea
        value={note}
        maxLength={MAX_NOTE}
        rows={2}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Optional"
      />
    </label>
  );

  let body;
  if (!signedIn) {
    body = (
      <div className="suggest">
        <p className="muted">Sign in to suggest {isAlbum ? "an album" : "a movie"} for the list.</p>
        <button className="all-albums-btn suggest-send" onClick={onSignIn}>
          Sign in
        </button>
      </div>
    );
  } else if (state === "sent") {
    body = (
      <div className="suggest">
        <p className="suggest-done">Thanks! We'll take a look.</p>
        <button className="all-albums-btn suggest-send" onClick={onClose}>
          Done
        </button>
      </div>
    );
  } else if (picked) {
    const s: Suggestion = {
      kind,
      title: picked.title,
      creator: picked.creator,
      sourceId: picked.id,
      year: picked.year,
      artwork: picked.artwork,
      note,
    };
    body = (
      <form className="suggest" onSubmit={(e) => e.preventDefault()}>
        <div className="suggest-hit picked">
          <HitArt hit={picked} poster={!isAlbum} />
          <span className="catalog-text">
            <span className="catalog-title">{picked.title}</span>
            <span className="catalog-meta">{meta(picked)}</span>
          </span>
          <button type="button" className="suggest-link" onClick={() => setPicked(null)}>
            Change
          </button>
        </div>
        {onBuild ? (
          <>
            {building === "limit" && <p className="suggest-error">You've added 10 today. Try again tomorrow.</p>}
            {building === "failed" && <p className="suggest-error">Couldn't make the page. Try again in a moment.</p>}
            <button
              type="button"
              className="all-albums-btn suggest-send"
              disabled={building === "building"}
              onClick={() => void build(picked)}
            >
              {building === "building" ? "Making the page…" : "Add it"}
            </button>
            {building === "building" && <p className="muted suggest-wait">This takes about half a minute.</p>}
          </>
        ) : (
          <>
            {noteField}
            {sendButton(s)}
          </>
        )}
      </form>
    );
  } else if (manual) {
    const s: Suggestion | null = title.trim() ? { kind, title, creator, note } : null;
    body = (
      <form className="suggest" onSubmit={(e) => e.preventDefault()}>
        <label>
          <span>Title</span>
          <input value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label>
          <span>{isAlbum ? "Artist" : "Year or director"}</span>
          <input
            value={creator}
            maxLength={MAX_TITLE}
            onChange={(e) => setCreator(e.target.value)}
            placeholder="Optional"
          />
        </label>
        {noteField}
        {sendButton(s)}
        <button type="button" className="suggest-link" onClick={() => setManual(false)}>
          Back to search
        </button>
      </form>
    );
  } else {
    body = (
      <div className="suggest">
        <input
          type="search"
          className="suggest-search"
          aria-label={isAlbum ? "Search albums to suggest" : "Search movies to suggest"}
          placeholder={isAlbum ? "Search for an album or artist" : "Search for a movie"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus={!initialTitle}
        />
        {searchError && <p className="suggest-error">Search isn't working right now. You can type it in.</p>}
        {query.trim() && hits && hits.length === 0 && !searchError && <p className="muted">No matches.</p>}
        {query.trim() && hits && hits.length > 0 && (
          <ul className="suggest-hits">
            {hits.map((h) => {
              const here = alreadyHere(h, items, kind);
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    className="suggest-hit"
                    onClick={() => (here ? onOpenExisting?.(here.id) : setPicked(h))}
                  >
                    <HitArt hit={h} poster={!isAlbum} />
                    <span className="catalog-text">
                      <span className="catalog-title">{h.title}</span>
                      <span className="catalog-meta">{meta(h)}</span>
                    </span>
                    {here && <span className="suggest-here">Already here{here.rank ? ` · #${here.rank}` : ""}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <button
          type="button"
          className="suggest-link"
          onClick={() => {
            setTitle(query);
            setManual(true);
          }}
        >
          Not listed? Type it in
        </button>
      </div>
    );
  }

  return (
    <Sheet title={`Suggest ${isAlbum ? "an album" : "a movie"}`} onClose={onClose}>
      {body}
    </Sheet>
  );
}

const meta = (h: SearchHit) => [h.creator, h.year].filter(Boolean).join(" · ");

function HitArt({ hit, poster }: { hit: SearchHit; poster: boolean }) {
  return hit.artwork ? (
    <img className={poster ? "suggest-art poster" : "suggest-art"} src={hit.artwork} alt="" loading="lazy" />
  ) : (
    <span className={poster ? "suggest-art poster catalog-noart" : "suggest-art catalog-noart"} aria-hidden="true" />
  );
}
