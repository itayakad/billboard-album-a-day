import { useEffect, useMemo, useState } from "react";
import type { Album, AppState } from "./types";
import { albumForDate, dayNumber, formatDate, today } from "./lib/schedule";
import { emptyState, load, save } from "./lib/storage";
import { AlbumDetail } from "./components/AlbumDetail";
import { ProviderPicker } from "./components/ProviderPicker";
import { History } from "./components/History";
import { Stats } from "./components/Stats";
import { Settings } from "./components/Settings";

type Tab = "today" | "history" | "stats" | "settings";

const NAV_ICONS: Record<Tab, string> = { today: "◉", history: "▦", stats: "▮▮", settings: "⚙" };

export default function App() {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [error, setError] = useState("");
  const [state, setState] = useState<AppState>(load);
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState<Tab>("today");
  const [openDate, setOpenDate] = useState<string | null>(null);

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

  if (error) return <main className="center"><p>Couldn't load today's album ({error}).</p></main>;
  if (!albums) return <main className="center"><p className="muted">Loading…</p></main>;

  const shownDate = openDate ?? date;
  const entry = state.days[shownDate];
  const album = (entry && byId.get(entry.albumId)) || albumForDate(albums, shownDate);

  if (!state.provider) {
    return <ProviderPicker onPick={(provider) => setState((s) => ({ ...s, provider }))} />;
  }

  const rate = (d: string, albumId: string, stars: number, review: string) =>
    setState((s) => ({ ...s, days: { ...s.days, [d]: { albumId, stars, review: review || undefined } } }));

  return (
    <div className="app">
      <header>
        <div className="brand">
          <h1>Album a Day</h1>
          <p className="muted small">One album to listen to, every day.</p>
        </div>
        <nav>
          {(["today", "history", "stats", "settings"] as Tab[]).map((t) => (
            <button
              key={t}
              className={tab === t && !(t === "today" && openDate) ? "active" : ""}
              onClick={() => { setTab(t); setOpenDate(null); }}
            >
              <span className="nav-icon" aria-hidden="true">{NAV_ICONS[t]}</span>
              <span className="nav-label">{t[0].toUpperCase() + t.slice(1)}</span>
            </button>
          ))}
        </nav>
      </header>
      <main className={`tab-${tab}`}>
        {tab === "today" && (
          <div className="today">
            <p className="day">
              {openDate && openDate !== date && (
                <button className="link back" onClick={() => setOpenDate(null)}>← Today</button>
              )}
              <span className="date">{formatDate(shownDate)}</span>
              <span className="muted"> · #{dayNumber(shownDate)}</span>
            </p>
            <AlbumDetail album={album} entry={entry} provider={state.provider} onRate={(s, r) => rate(shownDate, album.id, s, r)} />
            {!openDate && entry?.stars && <p className="done">Come back tomorrow for a new album.</p>}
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
