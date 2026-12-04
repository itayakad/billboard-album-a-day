import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Album, AppState } from "./types";
import { albumForDate, today } from "./lib/schedule";
import { FitDate } from "./components/FitDate";
import { emptyState, load, save } from "./lib/storage";
import { AlbumDetail } from "./components/AlbumDetail";
import { useBlurb } from "./lib/blurb";
import { tint, useAlbumColors } from "./lib/colors";
import { useStatusTint } from "./lib/statusTint";
import { UnitContext, defaultUnit } from "./lib/units";
import { ProviderPicker } from "./components/ProviderPicker";
import { History } from "./components/History";
import { Stats } from "./components/Stats";
import { Settings } from "./components/Settings";
import { Collection } from "./components/Collection";
import { Catalog } from "./components/Catalog";
import { albumDay, rated as ratedAlbums } from "./lib/collection";
import { dataUrl } from "./lib/data";

type Tab = "today" | "collection" | "catalog" | "history" | "stats" | "settings";
type MenuTab = Exclude<Tab, "catalog">;

function MenuIcon({ tab }: { tab: MenuTab }) {
  const p = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (tab === "today")
    return (
      <svg {...p}>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="2.5" />
      </svg>
    );
  if (tab === "collection")
    return (
      <svg {...p}>
        <path d="M3 20l5-9 4 6 3-4 6 7z" />
        <rect x="6" y="3" width="5" height="5" rx="1" />
        <rect x="13" y="4" width="5" height="5" rx="1" />
      </svg>
    );
  if (tab === "history")
    return (
      <svg {...p}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  if (tab === "stats")
    return (
      <svg {...p}>
        <path d="M5 20V11M12 20V4M19 20v-6" />
      </svg>
    );
  return (
    <svg {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

const TAB_LABEL: Record<Tab, string> = {
  today: "Today",
  collection: "Collection",
  catalog: "All Albums",
  history: "History",
  stats: "Stats",
  settings: "Settings",
};
const MENU: MenuTab[] = ["today", "collection", "history", "stats", "settings"];

export default function App() {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [error, setError] = useState("");
  const [state, setState] = useState<AppState>(load);
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState<Tab>("today");
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // An album opened from All Albums (the list stays mounted underneath so search and scroll survive).
  const [catalogAlbum, setCatalogAlbum] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);

  useEffect(() => {
    fetch(dataUrl("albums.json"))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setAlbums)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => save(state), [state]);

  // Roll over at local midnight if the tab stays open.
  useEffect(() => {
    const t = setInterval(() => setDate(today()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Record today's album as seen, so it shows up in history.
  useEffect(() => {
    if (!albums) return;
    const albumId = albumForDate(albums, date).id;
    // Intentional: writes the visit into persisted user state (no-op if the day is already recorded).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((s) => (s.days[date] ? s : { ...s, days: { ...s.days, [date]: { albumId } } }));
  }, [albums, date]);

  const byId = useMemo(() => new Map((albums ?? []).map((a) => [a.id, a])), [albums]);
  // An album opened from Your Albums (Collection) or All Albums, shown over that screen.
  const viewingCatalogAlbum = (tab === "catalog" || tab === "collection") && catalogAlbum !== null;
  // The day a catalogue album was the user's album of the day (its rating and blurb live there), if any.
  const catalogDay = viewingCatalogAlbum ? albumDay(state, catalogAlbum, date) : null;
  const blurbDate = viewingCatalogAlbum ? (catalogDay ?? "") : (openDate ?? date);
  const blurbAlbumId = viewingCatalogAlbum
    ? catalogAlbum
    : albums
      ? (state.days[blurbDate]?.albumId ?? albumForDate(albums, blurbDate).id)
      : undefined;
  const blurb = useBlurb(blurbDate, blurbAlbumId);
  const colors = useAlbumColors(blurbAlbumId);
  const albumView = tab === "today" || viewingCatalogAlbum;
  // Status bar / Dynamic Island color: the glow's top color on an album view, else the plain background.
  const topColor = albumView && colors ? tint(colors[0]) : "#111214";
  useStatusTint(topColor);

  if (error)
    return (
      <main className="center">
        <p>Couldn't load today's album ({error}).</p>
      </main>
    );
  if (!albums)
    return (
      <main className="center">
        <p className="muted">Loading…</p>
      </main>
    );

  const shownDate = openDate ?? date;
  const dayEntry = state.days[shownDate];
  const album = (dayEntry && byId.get(dayEntry.albumId)) || albumForDate(albums, shownDate);
  // An album rated earlier from All Albums shows that rating until it's rated on its day.
  const earlier = state.albumRatings?.[album.id];
  const entry = dayEntry?.heat === undefined && earlier ? { ...dayEntry, heat: earlier.heat } : dayEntry;

  if (!state.provider) {
    return <ProviderPicker onPick={(provider) => setState((s) => ({ ...s, provider }))} />;
  }

  const rate = (d: string, albumId: string, heat: number, review: string) =>
    setState((s) => ({ ...s, days: { ...s.days, [d]: { albumId, heat, review: review || undefined } } }));

  // Rating an album that wasn't one of the user's days (from All Albums).
  const rateAlbum = (albumId: string, heat: number, review: string) =>
    setState((s) => ({
      ...s,
      albumRatings: { ...s.albumRatings, [albumId]: { heat, review: review || undefined, date } },
    }));
  const catalogViewed = catalogAlbum ? byId.get(catalogAlbum) : undefined;
  const openCatalogAlbum = (id: string) => {
    listScroll.current = mainRef.current?.scrollTop ?? 0;
    setCatalogAlbum(id);
  };
  const closeCatalogAlbum = () => {
    setCatalogAlbum(null);
    requestAnimationFrame(() => mainRef.current?.scrollTo?.({ top: listScroll.current }));
  };

  const rated = ratedAlbums(state, byId, date).length;
  const daysSeen = Object.keys(state.days).filter((d) => d <= date).length;
  const todayAlbum = albumForDate(albums, date);
  const found = ratedAlbums(state, byId, date).length;
  const menuSub = (t: MenuTab) =>
    t === "today"
      ? todayAlbum.title
      : t === "collection"
        ? `${found} ${found === 1 ? "album" : "albums"}`
        : t === "history"
          ? `${daysSeen} ${daysSeen === 1 ? "day" : "days"}`
          : t === "stats"
            ? `${rated} rated`
            : state.provider === "apple"
              ? "Apple Music"
              : "Spotify";

  return (
    <UnitContext.Provider value={state.unit ?? defaultUnit()}>
      <div className="app">
        <div
          className={`backdrop${albumView && colors ? " tinted" : ""}`}
          aria-hidden="true"
          style={colors ? ({ "--c1": tint(colors[0]), "--c2": tint(colors[1], 0.26) } as CSSProperties) : undefined}
        />
        <div className="status-tint" aria-hidden="true" style={{ backgroundColor: topColor }} />
        <header className="topbar">
          <div className="topbar-title">
            {tab === "today" && openDate && openDate !== date && (
              <button className="link back" onClick={() => setOpenDate(null)} aria-label="Back to today">
                ←
              </button>
            )}
            {viewingCatalogAlbum ? (
              <button
                className="link back"
                onClick={() => closeCatalogAlbum()}
                aria-label={tab === "catalog" ? "Back to all albums" : "Back to collection"}
              >
                ←
              </button>
            ) : (
              tab === "catalog" && (
                <button className="link back" onClick={() => setTab("collection")} aria-label="Back to collection">
                  ←
                </button>
              )
            )}
            {tab === "today" ? (
              <FitDate key={shownDate} date={shownDate} />
            ) : (
              <span className="date" key={tab}>
                {tab === "catalog" ? `All ${albums.length} Albums` : TAB_LABEL[tab]}
              </span>
            )}
          </div>
          <div className={`menu${menuOpen ? " open" : ""}`}>
            <button
              className="menu-btn"
              aria-label="Menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <span />
              <span />
              <span />
            </button>
            <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
            <div className="menu-list" role="menu" aria-hidden={!menuOpen}>
              {MENU.map((t, i) => {
                const active = (tab === t || (t === "collection" && tab === "catalog")) && !(t === "today" && openDate);
                return (
                  <button
                    key={t}
                    role="menuitem"
                    tabIndex={menuOpen ? 0 : -1}
                    style={{ "--i": i } as CSSProperties}
                    className={active ? "active" : ""}
                    onClick={() => {
                      setTab(t);
                      setOpenDate(null);
                      setCatalogAlbum(null);
                      setMenuOpen(false);
                    }}
                  >
                    <span className="menu-icon">
                      <MenuIcon tab={t} />
                    </span>
                    <span className="menu-text">
                      <span className="menu-label">{TAB_LABEL[t]}</span>
                      <span className="menu-sub">{menuSub(t)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </header>
        <main className={viewingCatalogAlbum ? "tab-today tab-catalog-album" : `tab-${tab}`} ref={mainRef}>
          {tab === "today" && (
            <div className="today">
              <AlbumDetail
                album={album}
                entry={entry}
                provider={state.provider}
                blurb={blurb?.blurb}
                source={blurb?.source}
                onRate={(s, r) => rate(shownDate, album.id, s, r)}
              />
            </div>
          )}
          {tab === "history" && (
            <History
              state={state}
              byId={byId}
              todayDate={date}
              onOpen={(d) => {
                setOpenDate(d);
                setTab("today");
              }}
            />
          )}
          {tab === "collection" && (
            <div hidden={viewingCatalogAlbum}>
              <Collection
                state={state}
                byId={byId}
                todayDate={date}
                onOpen={openCatalogAlbum}
                onRushmore={(rushmore) => setState((s) => ({ ...s, rushmore }))}
                onBackdrop={(backdrop) => setState((s) => ({ ...s, backdrop }))}
                onAllAlbums={() => setTab("catalog")}
              />
            </div>
          )}
          {tab === "catalog" && (
            <div hidden={viewingCatalogAlbum}>
              <Catalog albums={albums} onOpen={openCatalogAlbum} />
            </div>
          )}
          {viewingCatalogAlbum && catalogViewed && (
            <div className="today">
              <AlbumDetail
                album={catalogViewed}
                entry={catalogDay ? state.days[catalogDay] : state.albumRatings?.[catalogViewed.id]}
                provider={state.provider}
                blurb={blurb?.blurb}
                source={blurb?.source}
                blurbPlaceholder={
                  catalogDay
                    ? "There's no write-up for this album yet."
                    : "The write-up for this album arrives the day it's your album of the day."
                }
                onRate={(h, r) =>
                  catalogDay ? rate(catalogDay, catalogViewed.id, h, r) : rateAlbum(catalogViewed.id, h, r)
                }
              />
            </div>
          )}
          {tab === "stats" && <Stats state={state} byId={byId} todayDate={date} />}
          {tab === "settings" && (
            <Settings
              state={state}
              onProvider={(provider) => setState((s) => ({ ...s, provider }))}
              onUnit={(unit) => setState((s) => ({ ...s, unit }))}
              onImport={(s) => setState((cur) => ({ ...s, provider: s.provider ?? cur.provider }))}
              onReset={() => {
                setState((s) => ({ ...emptyState(), provider: s.provider }));
                setOpenDate(null);
              }}
            />
          )}
        </main>
      </div>
    </UnitContext.Provider>
  );
}
