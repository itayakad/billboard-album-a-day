import { useEffect, useMemo, useState } from "react";
import type { Album, AppState } from "./types";
import { albumForDate, compactDate, today } from "./lib/schedule";
import { emptyState, load, save } from "./lib/storage";
import { AlbumDetail } from "./components/AlbumDetail";
import { useBlurb } from "./lib/blurb";
import { ProviderPicker } from "./components/ProviderPicker";
import { History } from "./components/History";
import { Stats } from "./components/Stats";
import { Settings } from "./components/Settings";

type Tab = "today" | "history" | "stats" | "settings";

const TAB_LABEL: Record<Tab, string> = { today: "Today", history: "History", stats: "Stats", settings: "Settings" };
const NAV_ICONS: Record<Tab, string> = { today: "◉", history: "▦", stats: "▮▮", settings: "⚙" };

export default function App() {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [error, setError] = useState("");
  const [state, setState] = useState<AppState>(load);
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState<Tab>("today");
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetch("./albums.json")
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
    setState((s) => (s.days[date] ? s : { ...s, days: { ...s.days, [date]: { albumId } } }));
  }, [albums, date]);

  const byId = useMemo(() => new Map((albums ?? []).map((a) => [a.id, a])), [albums]);
  const blurbDate = openDate ?? date;
  const blurbAlbumId = albums ? (state.days[blurbDate]?.albumId ?? albumForDate(albums, blurbDate).id) : undefined;
  const blurb = useBlurb(blurbDate, blurbAlbumId);

  if (error) return <main className="center"><p>Couldn't load today's album ({error}).</p></main>;
  if (!albums) return <main className="center"><p className="muted">Loading…</p></main>;

  const shownDate = openDate ?? date;
  const entry = state.days[shownDate];
  const album = (entry && byId.get(entry.albumId)) || albumForDate(albums, shownDate);

  if (!state.provider) {
    return <ProviderPicker onPick={(provider) => setState((s) => ({ ...s, provider }))} />;
  }

  const rate = (d: string, albumId: string, heat: number, review: string) =>
    setState((s) => ({ ...s, days: { ...s.days, [d]: { albumId, heat, review: review || undefined } } }));

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-title">
          {tab === "today" && openDate && openDate !== date && (
            <button className="link back" onClick={() => setOpenDate(null)} aria-label="Back to today">←</button>
          )}
          <span className="date">{tab === "today" ? compactDate(shownDate) : TAB_LABEL[tab]}</span>
        </div>
        <div className="menu">
          <button className="menu-btn" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>☰</button>
          {menuOpen && (
            <>
              <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
              <div className="menu-list" role="menu">
                {(["today", "history", "stats", "settings"] as Tab[]).map((t) => (
                  <button
                    key={t}
                    role="menuitem"
                    className={tab === t && !(t === "today" && openDate) ? "active" : ""}
                    onClick={() => { setTab(t); setOpenDate(null); setMenuOpen(false); }}
                  >
                    <span className="nav-icon" aria-hidden="true">{NAV_ICONS[t]}</span>
                    {TAB_LABEL[t]}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>
      <main className={`tab-${tab}`}>
        {tab === "today" && (
          <div className="today">
            <AlbumDetail album={album} entry={entry} provider={state.provider} blurb={blurb?.blurb} onRate={(s, r) => rate(shownDate, album.id, s, r)} />
          </div>
        )}
        {tab === "history" && (
          <History state={state} byId={byId} todayDate={date} onOpen={(d) => { setOpenDate(d); setTab("today"); }} />
        )}
        {tab === "stats" && <Stats state={state} byId={byId} todayDate={date} />}
        {tab === "settings" && (
          <Settings
            state={state}
            onProvider={(provider) => setState((s) => ({ ...s, provider }))}
            onImport={(s) => setState((cur) => ({ ...s, provider: s.provider ?? cur.provider }))}
            onReset={() => { setState((s) => ({ ...emptyState(), provider: s.provider })); setOpenDate(null); }}
          />
        )}
      </main>
    </div>
  );
}
