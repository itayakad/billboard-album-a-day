import { useMemo, useRef, useState } from "react";
import type { Album, AppState, BackdropId } from "../types";
import { BackdropBack } from "./Backdrop";
import { BACKDROPS, rated, setRushmoreSlot } from "../lib/collection";
import { CoverFlow, type CoverFlowHandle } from "./CoverFlow";
import { HeatChip } from "./HeatSlider";
import { Rushmore } from "./Rushmore";
import { Sheet } from "./Sheet";
import { HeatCurveChart } from "./HeatCurveChart";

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

type Open = { kind: "backdrop" } | { kind: "slot"; slot: number } | null;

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
  const current = list[Math.min(index, list.length - 1)];

  return (
    <div className="collection">
      {/* sun/moon, stars and clouds stay behind the swipe; only the mountains and covers move */}
      <div className="hero-sky" aria-hidden="true">
        <BackdropBack id={backdrop} layer="sky" wide />
      </div>
      {/* stays put on the headings' row while the panels swipe */}
      <button
        className="rushmore-edit hero-edit"
        aria-label="Change backdrop"
        onClick={() => setOpen({ kind: "backdrop" })}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
          <path d="M13.5 6.5l4 4" />
        </svg>
      </button>
      <div
        className="hero-panels"
        ref={hero}
        onScroll={(e) => setHeroPage(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth + GAP)))}
      >
        <section className="hero-panel" aria-label="Mount Rushmore">
          <h2 className="col-title hero-title">Your GOATs</h2>
          <Rushmore backdrop={backdrop} land slots={slots} onSlot={(slot) => setOpen({ kind: "slot", slot })} />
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
              className="icon-btn"
              aria-label="Shuffle"
              onClick={() => flow.current?.scrollTo(Math.floor(Math.random() * list.length))}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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

      <button className="all-albums-btn" onClick={onAllAlbums}>
        All Albums
        <span aria-hidden="true">›</span>
      </button>

      {open?.kind === "backdrop" && (
        <Sheet
          title="Choose a Backdrop"
          subtitle="Customize the Mount Rushmore background."
          onClose={() => setOpen(null)}
        >
          <div className="backdrop-grid">
            {BACKDROPS.map((b) => (
              <button
                key={b.id}
                className={`backdrop-opt${b.id === backdrop ? " selected" : ""}`}
                aria-pressed={b.id === backdrop}
                onClick={() => {
                  onBackdrop(b.id);
                  setOpen(null);
                }}
              >
                <Rushmore backdrop={b.id} slots={slots} />
                <span>{b.label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {open?.kind === "slot" && (
        <Sheet
          title={`Favorite #${open.slot + 1}`}
          subtitle={mine.length ? "Pick from albums you've rated." : "Rate albums to add them here."}
          onClose={() => setOpen(null)}
        >
          <div className="pick-grid">
            {mine.map(({ album: a }) => {
              const placed = state.rushmore?.indexOf(a.id) ?? -1;
              return (
                <button
                  key={a.id}
                  className={`pick${placed === open.slot ? " selected" : ""}`}
                  onClick={() => {
                    onRushmore(setRushmoreSlot(state.rushmore, open.slot, a.id));
                    setOpen(null);
                  }}
                >
                  {a.artwork ? (
                    <img src={a.artwork.replace("600x600", "300x300")} alt="" loading="lazy" />
                  ) : (
                    <span className="pick-text">{a.title}</span>
                  )}
                  <span className="pick-title">{a.title}</span>
                  {placed >= 0 && <span className="pick-badge">#{placed + 1}</span>}
                </button>
              );
            })}
          </div>
          {slots[open.slot] && (
            <button
              className="sheet-remove"
              onClick={() => {
                onRushmore(setRushmoreSlot(state.rushmore, open.slot, null));
                setOpen(null);
              }}
            >
              Remove from Mount Rushmore
            </button>
          )}
        </Sheet>
      )}
    </div>
  );
}
