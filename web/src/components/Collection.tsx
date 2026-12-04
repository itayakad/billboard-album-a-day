import { useMemo, useRef, useState } from "react";
import type { Album, AppState, BackdropId } from "../types";
import { BackdropBack } from "./Backdrop";
import { BACKDROPS, rated, setRushmoreSlot } from "../lib/collection";
import { CoverFlow, type CoverFlowHandle } from "./CoverFlow";
import { HeatChip } from "./HeatSlider";
import { Rushmore } from "./Rushmore";
import { Sheet } from "./Sheet";
import { HeatCurveChart } from "./HeatCurveChart";
import { HeroEditButton } from "./HeroEditButton";

interface Props {
  state: AppState;
  byId: Map<string, Album>;
  todayDate: string;
  /** Open an album's page (tapping the center cover). */
  onOpen: (albumId: string) => void;
  onRushmore: (slots: (string | null)[]) => void;
  onBackdrop: (id: BackdropId) => void;
  onAllAlbums: () => void;
}

type Open = { kind: "backdrop" } | { kind: "goats"; slot: number } | null;

export function Collection({ state, byId, todayDate, onOpen, onRushmore, onBackdrop, onAllAlbums }: Props) {
  const mine = useMemo(() => rated(state, byId, todayDate), [state, byId, todayDate]);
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
  const slots = [0, 1, 2, 3].map((i) => byId.get(state.rushmore?.[i] ?? "") ?? null);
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
          <h2 className="col-title hero-title">Your GOATs</h2>
          <HeroEditButton label="Edit GOATs" onClick={() => setOpen({ kind: "goats", slot: firstEmpty })} />
          <Rushmore
            backdrop={backdrop}
            land
            slots={slots}
            onSlot={(slot) => {
              const a = slots[slot];
              // a filled cover opens its album page; an empty one opens the GOATs menu on that spot
              if (a) onOpen(a.id);
              else setOpen({ kind: "goats", slot });
            }}
          />
        </section>
        <section className="hero-panel" aria-label="Your temperatures">
          <HeatCurveChart heats={mine.map((d) => d.heat!)} backdrop={backdrop} />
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

      <div className="col-head">
        <h2 className="col-title">Your Albums</h2>
        {list.length > 1 && (
          <div className="col-actions">
            <button
              className="icon-btn round-btn"
              aria-label="Shuffle"
              onClick={() => flow.current?.scrollTo(Math.floor(Math.random() * list.length))}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <p className="muted col-empty">Albums you rate on the Today screen collect here.</p>
      ) : (
        <>
          <CoverFlow
            ref={flow}
            initialIndex={start}
            albums={list.map((d) => d.album)}
            onIndex={setIndex}
            onOpen={(i) => onOpen(list[i].album.id)}
          />
          {current && (
            <div className="col-caption">
              <h3 className="col-album">{current.album.title}</h3>
              <p className="col-meta">
                {current.album.performer} · {current.album.releaseYear}
              </p>
              {current.heat !== undefined && <HeatChip heat={current.heat} />}
            </div>
          )}
        </>
      )}

      <div className="col-buttons">
        <button className="all-albums-btn" onClick={() => setOpen({ kind: "backdrop" })}>
          Customize
        </button>
        <button className="all-albums-btn" onClick={onAllAlbums}>
          All Albums
        </button>
      </div>

      {open?.kind === "backdrop" && (
        <Sheet title="Choose a Backdrop" onClose={() => setOpen(null)}>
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
                <Rushmore backdrop={b.id} slots={slots} />
                <span>{b.label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {open?.kind === "goats" && (
        <Sheet
          title="Your GOATs"
          subtitle={mine.length ? "Tap a spot, then an album to put there." : "Rate albums to add them to your GOATs."}
          onClose={() => setOpen(null)}
        >
          <div className="pick-grid goat-row">
            {slots.map((a, i) => (
              <div key={i} className={`pick goat-slot${i === open.slot ? " selected" : ""}`}>
                <button
                  className="goat-pick"
                  aria-label={a ? `GOAT ${i + 1}: ${a.title}` : `GOAT ${i + 1}: empty`}
                  aria-pressed={i === open.slot}
                  onClick={() => setOpen({ kind: "goats", slot: i })}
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
                    onClick={() => onRushmore(setRushmoreSlot(state.rushmore, i, null))}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          <hr className="sheet-divider" />
          <div className="pick-grid goat-grid">
            {mine.map(({ album: a }) => {
              const placed = state.rushmore?.indexOf(a.id) ?? -1;
              return (
                <button
                  key={a.id}
                  className={`pick${placed >= 0 ? " placed" : ""}`}
                  onClick={() => {
                    const next = setRushmoreSlot(state.rushmore, open.slot, a.id);
                    onRushmore(next);
                    // move on to the next empty spot, if any, so several GOATs can be picked in a row
                    const empty = next.indexOf(null);
                    setOpen({ kind: "goats", slot: empty >= 0 ? empty : open.slot });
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
        </Sheet>
      )}
    </div>
  );
}
