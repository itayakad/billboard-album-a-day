import { useMemo, useRef, useState } from "react";
import type { Album, AppState, BackdropId, CoverItem, Media, Movie } from "../types";
import { BackdropBack } from "./Backdrop";
import { BACKDROPS, RUSHMORE_SIZE, rated, ratedMovies, setRushmoreSlot } from "../lib/collection";
import { CoverFlow, type CoverFlowHandle } from "./CoverFlow";
import { HeatChip } from "./HeatSlider";
import { Rushmore } from "./Rushmore";
import { Sheet } from "./Sheet";
import { HeatCurveChart } from "./HeatCurveChart";
import { NavIcon } from "./NavIcon";

interface Props {
  state: AppState;
  byId: Map<string, Album>;
  todayDate: string;
  /** Albums (four GOATs on the mountains) or movies (two posters on the same backdrop, no mountains). */
  media?: Media;
  movies?: Movie[];
  /** Open an album's page (tapping the center cover). */
  onOpen: (albumId: string) => void;
  /** Open a movie's page; without it, tapping a movie does nothing (no movie page yet). */
  onOpenMovie?: (movieId: string) => void;
  onRushmore: (slots: (string | null)[]) => void;
  onMovieRushmore?: (slots: (string | null)[]) => void;
  onBackdrop: (id: BackdropId) => void;
  onAllAlbums: () => void;
  onAllMovies?: () => void;
  onSettings: () => void;
  /** Open the calendar (left of Settings). */
  onCalendar?: () => void;
}

/** The Customize sheet, on its Backdrop or Favorites (GOATs) tab; slot = the GOAT spot being filled. */
type Open = { tab: "backdrop" | "favorites"; slot: number } | null;

const poster = (m: Movie): CoverItem => ({ id: m.id, title: m.title, artwork: m.poster });

/** One rated album or movie, as the Profile screen shows it. */
interface Item {
  cover: CoverItem;
  meta: string;
  heat: number;
}

export function Collection({
  state,
  byId,
  todayDate,
  media = "albums",
  movies = [],
  onOpen,
  onOpenMovie,
  onRushmore,
  onMovieRushmore,
  onBackdrop,
  onAllAlbums,
  onAllMovies,
  onSettings,
  onCalendar,
}: Props) {
  const isMovies = media === "movies";
  const movieById = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  const mine: Item[] = useMemo(
    () =>
      isMovies
        ? ratedMovies(state, movieById, todayDate).map((r) => ({
            cover: poster(r.movie),
            meta: String(r.movie.year),
            heat: r.heat,
          }))
        : rated(state, byId, todayDate).map((d) => ({
            cover: d.album,
            meta: `${d.album.performer} · ${d.album.releaseYear}`,
            heat: d.heat!,
          })),
    [isMovies, state, byId, movieById, todayDate],
  );
  // Start in the middle of Your Albums so there are covers on both sides.
  const [start] = useState(() => Math.floor(mine.length / 2));
  const [index, setIndex] = useState(start);
  const [open, setOpen] = useState<Open>(null);
  const flow = useRef<CoverFlowHandle>(null);
  const hero = useRef<HTMLDivElement>(null);
  const [heroPage, setHeroPage] = useState(0);
  const GAP = 16; // keep in sync with .hero-panels gap in styles.css
  const goHero = (i: number) =>
    hero.current?.scrollTo?.({ left: i * (hero.current.clientWidth + GAP), behavior: "smooth" });

  const list = mine;
  const backdrop = state.backdrop ?? "sunset";
  const size = RUSHMORE_SIZE[media];
  const picks = isMovies ? state.movieRushmore : state.rushmore;
  const slots: (CoverItem | null)[] = Array.from({ length: size }, (_, i) => {
    const id = picks?.[i] ?? "";
    if (!isMovies) return byId.get(id) ?? null;
    const m = movieById.get(id);
    return m ? poster(m) : null;
  });
  const setPicks = (next: (string | null)[]) => (isMovies ? onMovieRushmore?.(next) : onRushmore(next));
  const open1 = (id: string) => (isMovies ? onOpenMovie?.(id) : onOpen(id));
  const noun = isMovies ? "movie" : "album";
  const firstEmpty = Math.max(slots.indexOf(null), 0);
  const current = list[Math.min(index, list.length - 1)];

  return (
    <div className={`collection theme-${backdrop}`}>
      {/* sun/moon, stars and clouds stay behind the swipe; only the mountains and covers move */}
      <div className="hero-sky" aria-hidden="true">
        <BackdropBack id={backdrop} layer="sky" wide />
      </div>
      <div
        className="hero-panels"
        ref={hero}
        onScroll={(e) => setHeroPage(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth + GAP)))}
      >
        <section className="hero-panel" aria-label="Mount Rushmore">
          {/* the title moved to the top bar; keep its space so the art lines up with the sky and the
              Temperatures panel (which keeps its Avg Temp heading) */}
          <div className="hero-title hero-title-spacer" aria-hidden="true" />
          <Rushmore
            backdrop={backdrop}
            land
            posters={isMovies}
            slots={slots}
            onSlot={(slot) => {
              const a = slots[slot];
              // a filled cover opens its page; an empty one opens Customize → Favorites on that spot
              if (a) open1(a.id);
              else setOpen({ tab: "favorites", slot });
            }}
          />
        </section>
        <section className="hero-panel" aria-label="Your temperatures">
          <HeatCurveChart heats={mine.map((d) => d.heat)} backdrop={backdrop} />
        </section>
      </div>
      <div className="dots" role="tablist">
        {["Mount Rushmore", "Temperatures"].map((label, i) => (
          <button
            key={label}
            role="tab"
            aria-selected={heroPage === i}
            aria-label={label}
            className={heroPage === i ? "dot on" : "dot"}
            onClick={() => goHero(i)}
          />
        ))}
      </div>

      {list.length === 0 ? (
        <p className="muted col-empty">
          {isMovies ? "Movies you rate collect here." : "Albums you rate on the Today screen collect here."}
        </p>
      ) : (
        <>
          <CoverFlow
            key={media}
            ref={flow}
            initialIndex={start}
            posters={isMovies}
            albums={list.map((d) => d.cover)}
            onIndex={setIndex}
            onOpen={(i) => open1(list[i].cover.id)}
          />
          {current && (
            <div className="col-caption">
              <h3 className="col-album one-line" title={current.cover.title}>
                {current.cover.title}
              </h3>
              <p className="col-meta one-line">{current.meta}</p>
              <HeatChip heat={current.heat} />
            </div>
          )}
        </>
      )}

      <div className="col-buttons">
        {isMovies ? (
          <button className="all-albums-btn" onClick={onAllMovies} disabled={!onAllMovies}>
            All Movies
          </button>
        ) : (
          <button className="all-albums-btn" onClick={onAllAlbums}>
            All Albums
          </button>
        )}
        <button className="all-albums-btn" onClick={() => setOpen({ tab: "backdrop", slot: firstEmpty })}>
          Customize
        </button>
        {onCalendar && (
          <button className="all-albums-btn settings-btn" aria-label="Calendar" onClick={onCalendar}>
            <NavIcon kind="calendar" />
          </button>
        )}
        <button className="all-albums-btn settings-btn" aria-label="Settings" onClick={onSettings}>
          <NavIcon kind="settings" />
        </button>
      </div>

      {open && (
        <Sheet
          title="Customize"
          subtitle={
            open.tab === "favorites"
              ? mine.length
                ? `Tap a spot, then ${isMovies ? "a movie" : "an album"} to put there.`
                : `Rate ${noun}s to add them to your GOATs.`
              : undefined
          }
          onClose={() => setOpen(null)}
        >
          <div className="seg customize-tabs" role="tablist">
            {(["backdrop", "favorites"] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={open.tab === t}
                className={open.tab === t ? "seg-btn on" : "seg-btn"}
                onClick={() => setOpen({ ...open, tab: t })}
              >
                {t === "backdrop" ? "Backdrop" : "Favorites"}
              </button>
            ))}
          </div>
          {open.tab === "backdrop" ? (
            <div className="backdrop-grid">
              {BACKDROPS.map((b) => (
                <button
                  key={b.id}
                  className={`backdrop-opt${b.id === backdrop ? " selected" : ""}`}
                  aria-pressed={b.id === backdrop}
                  onClick={() => {
                    onBackdrop(b.id); // stays open, so backdrops can be compared
                  }}
                >
                  <Rushmore backdrop={b.id} slots={slots} posters={isMovies} />
                  <span>{b.label}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className={`pick-grid goat-row${isMovies ? " goat-row-movies" : ""}`}>
                {slots.map((a, i) => (
                  <div key={i} className={`pick goat-slot${i === open.slot ? " selected" : ""}`}>
                    <button
                      className="goat-pick"
                      aria-label={a ? `GOAT ${i + 1}: ${a.title}` : `GOAT ${i + 1}: empty`}
                      aria-pressed={i === open.slot}
                      onClick={() => setOpen({ tab: "favorites", slot: i })}
                    >
                      {a?.artwork ? (
                        <img src={a.artwork.replace("600x600", "300x300")} alt="" />
                      ) : (
                        <span className="pick-text">{a ? a.title : "+"}</span>
                      )}
                      <span className="pick-title">{a ? a.title : "\u00a0"}</span>
                    </button>
                    {a && (
                      <button
                        className="goat-remove"
                        aria-label={`Remove ${a.title} from GOATs`}
                        onClick={() => setPicks(setRushmoreSlot(picks, i, null, size))}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <hr className="sheet-divider" />
              <div className={`pick-grid goat-grid${isMovies ? " goat-grid-movies" : ""}`}>
                {mine.map(({ cover: a }) => {
                  const placed = picks?.indexOf(a.id) ?? -1;
                  return (
                    <button
                      key={a.id}
                      className={`pick${placed >= 0 ? " placed" : ""}`}
                      onClick={() => {
                        const next = setRushmoreSlot(picks, open.slot, a.id, size);
                        setPicks(next);
                        // move on to the next empty spot, if any, so several GOATs can be picked in a row
                        const empty = next.indexOf(null);
                        setOpen({ tab: "favorites", slot: empty >= 0 ? empty : open.slot });
                      }}
                    >
                      {a.artwork ? (
                        <img src={a.artwork.replace("600x600", "300x300")} alt="" loading="lazy" />
                      ) : (
                        <span className="pick-text">{a.title}</span>
                      )}
                      <span className="pick-title">{a.title}</span>
                      {placed >= 0 && (
                        <span className="pick-badge" aria-label="In your GOATs">
                          ★
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}
