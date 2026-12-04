import { useMemo, useRef, useState } from "react";
import type { Album, AppState, BackdropId } from "../types";
import { BACKDROPS, SORTS, discovered, setRushmoreSlot, sortDiscovered, type SortKey } from "../lib/collection";
import { CoverFlow, type CoverFlowHandle } from "./CoverFlow";
import { HeatChip } from "./HeatSlider";
import { Rushmore } from "./Rushmore";
import { Sheet } from "./Sheet";

interface Props {
  state: AppState;
  byId: Map<string, Album>;
  todayDate: string;
  onOpen: (date: string) => void;
  onRushmore: (slots: (string | null)[]) => void;
  onBackdrop: (id: BackdropId) => void;
  onAllAlbums: () => void;
}

type Open = { kind: "backdrop" } | { kind: "slot"; slot: number } | { kind: "sort" } | null;

export function Collection({ state, byId, todayDate, onOpen, onRushmore, onBackdrop, onAllAlbums }: Props) {
  const [sort, setSort] = useState<SortKey>("recent");
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<Open>(null);
  const flow = useRef<CoverFlowHandle>(null);

  const mine = useMemo(() => discovered(state, byId, todayDate), [state, byId, todayDate]);
  const list = useMemo(() => sortDiscovered(mine, sort), [mine, sort]);
  const backdrop = state.backdrop ?? "sunset";
  const slots = [0, 1, 2, 3].map((i) => byId.get(state.rushmore?.[i] ?? "") ?? null);
  const current = list[Math.min(index, list.length - 1)];

  const pickSort = (k: SortKey) => {
    setSort(k);
    setIndex(0);
    flow.current?.scrollTo(0);
    setOpen(null);
  };

  return (
    <div className="collection">
      <Rushmore
        backdrop={backdrop}
        slots={slots}
        onSlot={(slot) => setOpen({ kind: "slot", slot })}
        onEditBackdrop={() => setOpen({ kind: "backdrop" })}
      />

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
            <button className="icon-btn" aria-label="Sort" onClick={() => setOpen({ kind: "sort" })}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8" strokeLinecap="round" />
                <circle cx="16" cy="7" r="2" />
                <circle cx="10" cy="17" r="2" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <p className="muted col-empty">Albums you discover each day collect here.</p>
      ) : (
        <>
          <CoverFlow
            ref={flow}
            albums={list.map((d) => d.album)}
            onIndex={setIndex}
            onOpen={(i) => onOpen(list[i].date)}
          />
          {current && (
            <div className="col-caption">
              <h3 className="col-album">{current.album.title}</h3>
              <p className="col-meta">
                {current.album.performer} · {current.album.releaseYear}
              </p>
              {current.heat !== undefined ? (
                <HeatChip heat={current.heat} />
              ) : (
                <span className="muted small">not rated</span>
              )}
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
          subtitle={mine.length ? "Pick from albums you've discovered." : "Discover albums to add them here."}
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

      {open?.kind === "sort" && (
        <Sheet title="Sort Your Albums" onClose={() => setOpen(null)}>
          <div className="sort-list">
            {SORTS.map((s) => (
              <button
                key={s.key}
                className={s.key === sort ? "selected" : ""}
                aria-pressed={s.key === sort}
                onClick={() => pickSort(s.key)}
              >
                {s.label}
                {s.key === sort && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
