import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Album, AppState } from "./types";
import { albumForDate, dayNumber, today } from "./lib/schedule";
import { CalendarSheet } from "./components/CalendarSheet";
import { ResultSheet } from "./components/ResultSheet";
import { FitDate } from "./components/FitDate";
import { emptyState, load, save } from "./lib/storage";
import type { Sync } from "./lib/sync";
import type { Account } from "./lib/account";
import { AuthScreen, type AuthActions } from "./components/AuthScreen";

const SYNC_ENABLED = import.meta.env.MODE !== "test";
// opened from a password-reset email: read before supabase-js consumes the URL hash
const RECOVERY = /(^|[#&])type=recovery(&|$)/.test(window.location.hash);
import { AlbumDetail } from "./components/AlbumDetail";
import { albumTheme, tint } from "./lib/colors";
import { useStatusTint } from "./lib/statusTint";
import { UnitContext, defaultUnit } from "./lib/units";
import { ProviderPicker } from "./components/ProviderPicker";
import { Settings } from "./components/Settings";
import { Collection } from "./components/Collection";
import { Catalog } from "./components/Catalog";
import { SKY_TOP, albumDay, rated as ratedAlbums } from "./lib/collection";
import { loadAlbums } from "./lib/data";
import { SnippetGame } from "./components/SnippetGame";
import { giveUp, needsGame, newGame, play } from "./lib/game";
import type { DayEntry, GameState } from "./types";
import { historyIds, pickShuffle } from "./lib/shuffle";
import { played, share, shareText, streak } from "./lib/share";
import { monthDay } from "./lib/calendar";

type Tab = "today" | "collection" | "catalog" | "settings" | "account";
type MenuTab = Exclude<Tab, "catalog" | "account">;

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
  settings: "Settings",
  account: "Account",
};
const MENU: MenuTab[] = ["today", "collection", "settings"];

/** Account actions for AuthScreen; the account code and Supabase load only when used. */
function authActions(db: Sync["db"] | null): AuthActions {
  const offline = "Can't reach the server right now. Try again in a moment.";
  const withDb =
    <A extends unknown[], R>(f: (m: typeof import("./lib/account"), db: Sync["db"], ...a: A) => Promise<R>) =>
    async (...a: A): Promise<R | string> => {
      if (!db) return offline;
      return f(await import("./lib/account"), db, ...a);
    };
  return {
    google: withDb((m, db) => m.signInGoogle(db)),
    signIn: withDb((m, db, e: string, p: string) => m.signIn(db, e, p)),
    signUp: withDb((m, db, e: string, p: string) => m.signUp(db, e, p)),
    forgot: withDb((m, db, e: string) => m.forgotPassword(db, e)) as AuthActions["forgot"],
    reset: withDb((m, db, p: string) => m.setPassword(db, p)),
  };
}

export default function App() {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [error, setError] = useState("");
  const [state, setState] = useState<AppState>(load);
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState<Tab>("today");
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  // The day whose snippet game just ended here (won or out of tries): its result sheet is open.
  const [resultFor, setResultFor] = useState<string | null>(null);
  // An album opened from All Albums (the list stays mounted underneath so search and scroll survive).
  const [catalogAlbum, setCatalogAlbum] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);

  useEffect(() => {
    loadAlbums()
      .then(setAlbums)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => save(state), [state]);

  // Mirror the user's data to Supabase (lib/sync.ts): sign in anonymously, merge and upload once, then push
  // changes in the background. Off in tests. The app never waits on it; localStorage stays the source.
  const sync = useRef<Sync | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [db, setDb] = useState<Sync["db"] | null>(null);
  useEffect(() => {
    if (!SYNC_ENABLED) return;
    const snapshot = state; // the state loaded from localStorage
    // loaded after the app is on screen: the Supabase library isn't in the first download
    void Promise.all([import("./lib/sync"), import("./lib/supabase")]).then(async ([{ Sync, merge }, { supabase }]) => {
      const s = new Sync(supabase());
      const merged = await s.start(snapshot);
      if (!merged) return;
      sync.current = s;
      const { accountOf } = await import("./lib/account");
      setAccount(accountOf(s.user));
      setDb(s.db);
      if (RECOVERY) setTab("account");
      // add what other devices saved (local wins on overlap); anything changed meanwhile is pushed below
      setState((cur) => (cur === snapshot ? merged : merge(cur, s.remote!)));
    });
    // once, on launch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!sync.current) return;
    const t = setTimeout(() => void sync.current?.push(state), 800);
    return () => clearTimeout(t);
  }, [state]);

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
  const todayDate = openDate ?? date;
  const shownAlbumId = viewingCatalogAlbum
    ? catalogAlbum
    : albums
      ? (state.days[todayDate]?.shuffle?.shownId ??
        state.days[todayDate]?.albumId ??
        albumForDate(albums, todayDate).id)
      : undefined;
  const shownAlbum = shownAlbumId ? byId.get(shownAlbumId) : undefined;
  // The background takes the album's colors during the snippet game too (the user chose this over hiding them).
  const colors = shownAlbum?.colors;
  const albumView = tab === "today" || viewingCatalogAlbum;
  // Status bar / Dynamic Island color: the glow's top color on an album view, else the plain background.
  // On Collection, All Albums and Settings, the chosen backdrop's sky fills the page (and themes menus and buttons),
  // so the status bar takes its top color.
  const collectionSky =
    (tab === "collection" || tab === "catalog" || tab === "settings" || tab === "account") && !viewingCatalogAlbum
      ? (state.backdrop ?? "sunset")
      : null;
  const topColor = albumView && colors ? tint(colors[0]) : collectionSky ? SKY_TOP[collectionSky] : "#111214";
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

  // A past day finished for the first time now (from the calendar) is late: it doesn't count toward the streak.
  const lateIf = (d: string, e?: DayEntry) => (d !== date && !played(e) ? { late: true } : {});
  const rate = (d: string, albumId: string, heat: number, review: string) =>
    setState((s) => ({
      ...s,
      days: {
        ...s.days,
        [d]: { ...s.days[d], ...lateIf(d, s.days[d]), albumId, heat, review: review || undefined },
      },
    }));

  const setGame = (d: string, albumId: string, f: (g: GameState) => GameState) =>
    setState((s) => {
      const e = s.days[d] ?? { albumId };
      const game = f(e.game ?? newGame());
      const late = game.result && !e.game?.result ? lateIf(d, e) : {};
      return { ...s, days: { ...s.days, [d]: { ...e, ...late, game } } };
    });
  const showGame = needsGame(album, dayEntry);
  // A shuffled album shown instead of the album of the day (after the game), until Restore.
  const shuffled = dayEntry?.shuffle ? byId.get(dayEntry.shuffle.shownId) : undefined;
  const canShuffle = tab === "today" && !showGame;
  const shuffle = () =>
    setState((s) => {
      const e = s.days[shownDate] ?? { albumId: album.id };
      const seen = e.shuffle?.seen ?? [];
      const next = pickShuffle(albums, album, new Set([...historyIds(s), ...seen]));
      if (!next) return s;
      return {
        ...s,
        days: { ...s.days, [shownDate]: { ...e, shuffle: { shownId: next.id, seen: [...seen, next.id] } } },
      };
    });
  const restore = () =>
    setState((s) => {
      const e = s.days[shownDate];
      if (!e?.shuffle) return s;
      const rest = { ...e };
      delete rest.shuffle;
      return { ...s, days: { ...s.days, [shownDate]: rest } };
    });

  // Rating an album that wasn't one of the user's days (from All Albums).
  const rateAlbum = (albumId: string, heat: number, review: string) =>
    setState((s) => ({
      ...s,
      albumRatings: { ...s.albumRatings, [albumId]: { heat, review: review || undefined, date } },
    }));
  const catalogViewed = catalogAlbum ? byId.get(catalogAlbum) : undefined;
  // The scrolling element of the list screen: All Albums scrolls its own list (under a fixed search row),
  // Collection scrolls the whole main area.
  const listScroller = () => mainRef.current?.querySelector<HTMLElement>(".catalog-scroll") ?? mainRef.current;
  const openCatalogAlbum = (id: string) => {
    listScroll.current = listScroller()?.scrollTop ?? 0;
    setCatalogAlbum(id);
  };
  const closeCatalogAlbum = () => {
    setCatalogAlbum(null);
    requestAnimationFrame(() => listScroller()?.scrollTo?.({ top: listScroll.current }));
  };

  const todayAlbum = albumForDate(albums, date);
  const todayHidden = needsGame(byId.get(state.days[date]?.albumId ?? "") ?? todayAlbum, state.days[date]);
  const streakDays = streak(state.days, date);
  const found = ratedAlbums(state, byId, date).length;
  const menuSub = (t: MenuTab) =>
    t === "today"
      ? todayHidden // don't give away the game's answer in the menu
        ? streakDays > 0
          ? `Play today's game · ${streakDays}-day streak`
          : "Play today's game"
        : todayAlbum.title
      : t === "collection"
        ? `${found} ${found === 1 ? "album" : "albums"}`
        : state.provider === "apple"
          ? "Apple Music"
          : "Spotify";

  return (
    <UnitContext.Provider value={state.unit ?? defaultUnit()}>
      <div className={collectionSky ? `app theme-${collectionSky}` : "app"}>
        <div
          className={`backdrop${albumView && colors ? " tinted" : ""}`}
          aria-hidden="true"
          style={colors ? ({ "--c1": tint(colors[0]), "--c2": tint(colors[1], 0.26) } as CSSProperties) : undefined}
        />
        {collectionSky && <div className={`page-sky sky-${collectionSky}`} aria-hidden="true" />}
        {/* keyed by color: a new element each change, so iOS re-samples it */}
        <div key={topColor} className="status-tint" aria-hidden="true" style={{ backgroundColor: topColor }} />
        <header className="topbar">
          <div className="topbar-title">
            {viewingCatalogAlbum ? (
              <button
                className="link back"
                onClick={() => closeCatalogAlbum()}
                aria-label={tab === "catalog" ? "Back to all albums" : "Back to collection"}
              >
                ←
              </button>
            ) : (
              (tab === "catalog" || tab === "account") && (
                <button
                  className="link back"
                  onClick={() => setTab(tab === "account" ? "settings" : "collection")}
                  aria-label={tab === "account" ? "Back to settings" : "Back to collection"}
                >
                  ←
                </button>
              )
            )}
            {tab === "today" ? (
              <>
                <button className="cal-btn" aria-label="Calendar" onClick={() => setCalOpen(true)}>
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="5" width="18" height="16" rx="3" />
                    <path d="M3 10h18M8 3v4M16 3v4" />
                  </svg>
                </button>
                <FitDate key={shownDate} date={shownDate} />
              </>
            ) : tab === "collection" && !viewingCatalogAlbum ? null : (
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
              {showGame ? (
                <SnippetGame
                  key={shownDate}
                  album={album}
                  albums={albums}
                  byId={byId}
                  game={dayEntry?.game ?? newGame()}
                  onGuess={(g) => {
                    const next = play(dayEntry?.game ?? newGame(), g, album.id);
                    if (next.result === "won" || next.result === "lost") setResultFor(shownDate);
                    setGame(shownDate, album.id, (cur) => play(cur, g, album.id));
                  }}
                  onGiveUp={() => setGame(shownDate, album.id, giveUp)}
                  day={shownDate !== date ? monthDay(shownDate) : undefined}
                  theme={state.backdrop}
                  vars={albumTheme(album.colors)}
                />
              ) : (
                <AlbumDetail
                  key={shuffled?.id ?? album.id}
                  album={shuffled ?? album}
                  entry={shuffled ? state.albumRatings?.[shuffled.id] : entry}
                  provider={state.provider}
                  onRate={(s, r) => (shuffled ? rateAlbum(shuffled.id, s, r) : rate(shownDate, album.id, s, r))}
                  onShare={
                    !shuffled && dayEntry?.game
                      ? () => share(shareText(dayNumber(shownDate), dayEntry.game!, album.id))
                      : undefined
                  }
                  streak={streakDays}
                  onShuffle={canShuffle ? shuffle : undefined}
                  onRestore={shuffled ? restore : undefined}
                />
              )}
            </div>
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
                onRate={(h, r) =>
                  catalogDay ? rate(catalogDay, catalogViewed.id, h, r) : rateAlbum(catalogViewed.id, h, r)
                }
              />
            </div>
          )}
          {tab === "account" && (
            <AuthScreen
              initialMode={RECOVERY ? "reset" : "signin"}
              actions={authActions(db)}
              onDone={() => {
                // a different account (or a newly linked one): reload so sync merges this device's data into it
                window.location.replace(window.location.pathname + window.location.search);
              }}
            />
          )}
          {tab === "settings" && (
            <Settings
              state={state}
              onProvider={(provider) => setState((s) => ({ ...s, provider }))}
              onUnit={(unit) => setState((s) => ({ ...s, unit }))}
              onImport={(s) => setState((cur) => ({ ...s, provider: s.provider ?? cur.provider }))}
              account={account}
              onOpenAccount={() => setTab("account")}
              onSignOut={async () => {
                const db = sync.current?.db;
                if (!db) return;
                const { signOut } = await import("./lib/account");
                await signOut(db);
                window.location.reload();
              }}
              onReset={() => {
                setState((s) => ({ ...emptyState(), provider: s.provider }));
                setOpenDate(null);
              }}
            />
          )}
        </main>
        {resultFor === shownDate && dayEntry?.game?.result && (
          <ResultSheet
            album={album}
            game={dayEntry.game}
            onShare={() => share(shareText(dayNumber(shownDate), dayEntry.game!, album.id))}
            onClose={() => setResultFor(null)}
            theme={state.backdrop}
            vars={albumTheme(album.colors)}
          />
        )}
        {calOpen && (
          <CalendarSheet
            albums={albums}
            byId={byId}
            days={state.days}
            today={date}
            shown={shownDate}
            covers={!!state.calendarCovers}
            onCovers={(on) => setState((s) => ({ ...s, calendarCovers: on }))}
            onPick={(d) => {
              setOpenDate(d === date ? null : d);
              setTab("today");
              setCalOpen(false);
            }}
            onClose={() => setCalOpen(false)}
            theme={state.backdrop}
            vars={albumTheme(colors)}
          />
        )}
      </div>
    </UnitContext.Provider>
  );
}
