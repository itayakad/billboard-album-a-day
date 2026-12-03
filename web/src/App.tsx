import { useEffect, useMemo, useState } from "react";
import type { Album, AppState } from "./types";
import { advanceIfDue, changeMode, initState, isDone, today } from "./lib/schedule";
import { clear, load, reconcile, save } from "./lib/storage";
import { AlbumDetail } from "./components/AlbumDetail";
import { History } from "./components/History";
import { Stats } from "./components/Stats";
import { Settings } from "./components/Settings";

type Tab = "today" | "history" | "stats" | "settings";

export default function App() {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [error, setError] = useState("");
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState<Tab>("today");
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    fetch("./albums.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`albums.json: HTTP ${r.status}`))))
      .then((list: Album[]) => {
        setAlbums(list);
        const saved = load();
        setState(advanceIfDue(saved ? reconcile(saved, list) : initState(list)));
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    if (state) save(state);
  }, [state]);

  // Pick up the next album if the app stays open past midnight.
  useEffect(() => {
    const t = setInterval(() => setState((s) => (s ? advanceIfDue(s) : s)), 60_000);
    return () => clearInterval(t);
  }, []);

  const byId = useMemo(() => new Map((albums ?? []).map((a) => [a.id, a])), [albums]);

  if (error) return <main className="center"><p>Couldn't load albums: {error}</p></main>;
  if (!albums || !state) return <main className="center"><p className="muted">Loading…</p></main>;

  const currentId = state.order[state.queueIndex];
  const shownId = openId ?? currentId;
  const album = byId.get(shownId)!;
  const finished = state.queueIndex === state.order.length - 1 && isDone(state, currentId);

  const rate = (id: number, stars: number, review: string) =>
    setState((s) => {
      if (!s) return s;
      const skipped = { ...s.skipped };
      delete skipped[id];
      return { ...s, skipped, ratings: { ...s.ratings, [id]: { stars, review: review || undefined, date: s.ratings[id]?.date ?? today() } } };
    });
  const skip = (id: number) => setState((s) => (s ? { ...s, skipped: { ...s.skipped, [id]: today() } } : s));
  const open = (id: number) => { setOpenId(id); setTab("today"); };

  return (
    <div className="app">
      <header>
        <h1>Album a Day</h1>
        <p className="muted small">Billboard 200 · all-time top {albums.length}</p>
        <nav>
          {(["today", "history", "stats", "settings"] as Tab[]).map((t) => (
            <button key={t} className={tab === t && !(t === "today" && openId !== null) ? "active" : ""} onClick={() => { setTab(t); setOpenId(null); }}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {tab === "today" && (
          <>
            <p className="day">
              {openId !== null && openId !== currentId ? (
                <button className="link" onClick={() => setOpenId(null)}>← back to today</button>
              ) : (
                <>{new Date(`${today()}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</>
              )}
            </p>
            <AlbumDetail
              album={album}
              total={albums.length}
              rating={state.ratings[shownId]}
              skipped={shownId in state.skipped}
              onRate={(s, r) => rate(shownId, s, r)}
              onSkip={shownId === currentId ? () => skip(shownId) : undefined}
            />
            {shownId === currentId && isDone(state, currentId) && (
              <p className="done">{finished ? "That's all 500. 🎉" : "Done for today. Your next album unlocks tomorrow."}</p>
            )}
          </>
        )}
        {tab === "history" && <History state={state} byId={byId} onOpen={open} />}
        {tab === "stats" && <Stats state={state} byId={byId} onOpen={open} />}
        {tab === "settings" && (
          <Settings
            state={state}
            onMode={(m) => setState((s) => (s ? changeMode(s, m, albums) : s))}
            onImport={(s) => setState(advanceIfDue(reconcile(s, albums)))}
            onReset={() => { clear(); setState(initState(albums)); setOpenId(null); }}
          />
        )}
      </main>
    </div>
  );
}
