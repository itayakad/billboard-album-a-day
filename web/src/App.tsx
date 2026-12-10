import { isSplashShowing, markReady, onReady, SPLASH_BG } from "./lib/splash";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { Album, AppState, Media, Movie, MovieTitle } from "./types";
import { SceneGame } from "./components/SceneGame";
import { MovieDetail } from "./components/MovieDetail";
import { MovieCatalog } from "./components/MovieCatalog";
import { SuggestSheet } from "./components/SuggestSheet";
import type { SuggestionKind } from "./lib/suggestions";
import { buildItem, loadCommunity, type Community } from "./lib/community";
import { RankTitle } from "./components/RankTitle";
import { MovieResultSheet } from "./components/MovieResultSheet";
import { SCENES, loadMovieTitles, loadMovies, movieForDate, movieShareText } from "./lib/movies";
import { albumForDate, dayNumber, today } from "./lib/schedule";
import { CommentsSheet } from "./components/CommentsSheet";
import { CalendarSheet } from "./components/CalendarSheet";
import { ResultSheet } from "./components/ResultSheet";
import { FitDate } from "./components/FitDate";
import { emptyState, load, save } from "./lib/storage";
import type { Sync } from "./lib/sync";
import type { Account } from "./lib/account";
import { AuthScreen } from "./components/AuthScreen";
import { NavIcon } from "./components/NavIcon";
import { Sheet } from "./components/Sheet";
import { usePageColor } from "./lib/pageColor";
import { usePageLoad } from "./lib/pageLoad";
import { PageLoader } from "./components/Splash";

const SYNC_ENABLED = import.meta.env.MODE !== "test";
import { AlbumDetail } from "./components/AlbumDetail";
import { albumTheme, tint } from "./lib/colors";
import { UnitContext, defaultUnit } from "./lib/units";
import { Settings } from "./components/Settings";
import { Collection } from "./components/Collection";
import { Catalog } from "./components/Catalog";
import { SKY_TOP, albumDay } from "./lib/collection";
import { loadAlbums } from "./lib/data";
import { SnippetGame } from "./components/SnippetGame";
import { giveUp, needsGame, newGame, play } from "./lib/game";
import type { DayEntry, GameState } from "./types";
import { historyIds, pickShuffle } from "./lib/shuffle";
import { SITE_URL, albumShareText, linkedAlbum, moviePlayed, played, share, shareText, streak } from "./lib/share";
import { monthDay } from "./lib/calendar";

type Tab = "today" | "collection" | "catalog" | "movies" | "account";

const TAB_LABEL: Record<Tab, string> = {
  today: "Today",
  collection: "Profile",
  catalog: "All Albums",
  movies: "All Movies",
  account: "Account",
};

/** Google sign-in for AuthScreen; the account code loads only when used. */
async function googleSignIn(db: Sync["db"] | null): Promise<string | null> {
  if (!db) return "Can't reach the server right now. Try again in a moment.";
  const { signInGoogle } = await import("./lib/account");
  return signInGoogle(db);
}

function CalendarButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="cal-btn" aria-label="Calendar" onClick={onClick}>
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
  );
}

export default function App() {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [error, setError] = useState("");
  const [state, setState] = useState<AppState>(load);
  const [date, setDate] = useState(today);
  // a shared album link (?album=<id>) opens that album's page from All albums
  const [tab, setTab] = useState<Tab>(() => (linkedAlbum() ? "catalog" : "today"));
  // Profile: albums or movies (the top-left switch); stays put while an album is opened and closed
  const [media, setMedia] = useState<Media>("albums");
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  // Comments (lib/comments.ts): the album whose thread is open, and comment counts for the Comments button
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  // The day whose snippet game just ended here (won or out of tries): its result sheet is open.
  const [resultFor, setResultFor] = useState<string | null>(null);
  // The weekend day whose scene game just ended here: its result sheet is open.
  const [movieResultFor, setMovieResultFor] = useState<string | null>(null);
  // An album opened from All Albums (the list stays mounted underneath so search and scroll survive).
  // a movie opened from All Movies or Profile, shown over that screen
  const [catalogMovie, setCatalogMovie] = useState<string | null>(null);
  // "Suggest an album/movie" from the bottom of All Albums / All Movies (with the search text)
  const [suggest, setSuggest] = useState<{ kind: SuggestionKind; query: string } | null>(null);
  // pages built from listeners' picks (lib/community.ts): listed under "Suggested by listeners", never daily
  const [community, setCommunity] = useState<Community>({ albums: [], movies: [] });
  const [catalogAlbum, setCatalogAlbum] = useState<string | null>(() => linkedAlbum());
  // drop ?album= once it's been opened, so a reload lands on Today
  useEffect(() => {
    if (!linkedAlbum()) return;
    const u = new URL(window.location.href);
    u.searchParams.delete("album");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, []);
  const mainRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);

  useEffect(() => {
    loadAlbums()
      .then(setAlbums)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  // Movies (the weekend pick) and every catalogue title (the scene game's guess search). Optional: without
  // them weekends show the album, as before.
  const [movies, setMovies] = useState<Movie[]>([]);
  const [movieTitles, setMovieTitles] = useState<MovieTitle[]>([]);
  useEffect(() => {
    loadMovies()
      .then(setMovies)
      .catch(() => {});
    loadMovieTitles()
      .then(setMovieTitles)
      .catch(() => {});
  }, []);

  useEffect(() => save(state), [state]);

  // Mirror the user's data to Supabase (lib/sync.ts): sign in anonymously, merge and upload once, then push
  // changes in the background. Off in tests. The app never waits on it; localStorage stays the source.
  const sync = useRef<Sync | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [db, setDb] = useState<Sync["db"] | null>(null);
  useEffect(() => {
    if (!SYNC_ENABLED) return;
    const snapshot = state; // the state loaded from localStorage
    // Returning from a Google link that failed (see lib/account.ts): read the error, then tidy the URL.
    const linkError = /error_code=/.test(window.location.href)
      ? (new URL(window.location.href).searchParams.get("error_code") ??
        new URLSearchParams(window.location.hash.slice(1)).get("error_code"))
      : null;
    // loaded after the app is on screen: the Supabase library isn't in the first download
    void Promise.all([import("./lib/sync"), import("./lib/supabase")]).then(async ([{ Sync, merge }, { supabase }]) => {
      const s = new Sync(supabase());
      const merged = await s.start(snapshot);
      if (!merged) return;
      sync.current = s;
      const { accountOf, signInExistingGoogle, withoutAuthError } = await import("./lib/account");
      if (linkError) {
        window.history.replaceState(null, "", withoutAuthError());
        // that Google account already has an account: sign in to it (local data merges in after)
        if (linkError === "identity_already_exists" && (await signInExistingGoogle(s.db)) === null) return;
      }
      setAccount(accountOf(s.user));
      setDb(s.db);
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

  // Let the launch splash (components/Splash.tsx) fade once there's something to show.
  useEffect(() => {
    if (albums || error) markReady();
  }, [albums, error]);

  // every album with a page: the list's, plus community ones (the list's own entry wins on the same id)
  const byId = useMemo(
    () => new Map([...community.albums, ...(albums ?? [])].map((a) => [a.id, a])),
    [albums, community.albums],
  );
  const listIds = useMemo(
    () => new Set([...(albums ?? []).map((a) => a.id), ...movies.map((m) => m.id)]),
    [albums, movies],
  );
  const communityAlbums = useMemo(() => community.albums.filter((a) => !listIds.has(a.id)), [community, listIds]);
  const communityMovies = useMemo(() => community.movies.filter((m) => !listIds.has(m.id)), [community, listIds]);
  const allMovies = useMemo(() => [...movies, ...communityMovies], [movies, communityMovies]);
  useEffect(() => {
    if (!db) return;
    loadCommunity(db)
      .then(setCommunity)
      .catch(() => {});
  }, [db]);
  // An album opened from Your Albums (Collection) or All Albums, shown over that screen.
  // (a shared link to an album we don't have shows the list rather than a blank page)
  const viewingCatalogAlbum =
    (tab === "catalog" || tab === "collection") && catalogAlbum !== null && (!albums || byId.has(catalogAlbum));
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
  const viewingMovie = (tab === "movies" || tab === "collection") && catalogMovie !== null;
  // the movie on screen: one opened from a list, or the weekend's on Today
  const pageMovie = viewingMovie
    ? allMovies.find((m) => m.id === catalogMovie)
    : tab === "today"
      ? movieForDate(movies, openDate ?? date)
      : null;
  // The background takes the album's (or movie poster's) colors, during the games too (the user chose this
  // over hiding them).
  const colors = pageMovie ? pageMovie.colors : shownAlbum?.colors;
  const albumView = tab === "today" || viewingCatalogAlbum || viewingMovie;
  // On Collection, All Albums, Settings and Account, the chosen backdrop's sky fills the page (and themes
  // menus and buttons). The page draws under the translucent status bar, so it colors that area too.
  const collectionSky =
    (tab === "collection" || tab === "catalog" || tab === "account" || tab === "movies") &&
    !viewingCatalogAlbum &&
    !viewingMovie
      ? (state.backdrop ?? "sunset")
      : null;
  // the color at the top of this screen, for iOS's fade under the status bar (lib/pageColor.ts)
  // while the launch splash covers the screen, the area under the clock takes its color
  const splashShowing = useSyncExternalStore(onReady, isSplashShowing);
  usePageColor(
    splashShowing
      ? SPLASH_BG
      : albumView && colors
        ? tint(colors[0])
        : collectionSky
          ? SKY_TOP[collectionSky]
          : "#111214",
  );

  // Each screen waits for its covers so they don't pop in after the rest (lib/pageLoad.ts).
  // The game's state is in the key so revealing the album (same day, same album) waits for its cover too.
  const page = usePageLoad(
    mainRef,
    `${tab}|${shownAlbumId ?? ""}|${todayDate}|${JSON.stringify(state.days[todayDate]?.game ?? null)}|${JSON.stringify(state.movieDays?.[todayDate]?.game ?? null)}`,
  );

  const countComments = (id: string | undefined) => {
    if (!db || !id) return;
    void import("./lib/comments")
      .then(({ commentCount }) => commentCount(db, id))
      .then((n) => setCommentCounts((c) => ({ ...c, [id]: n })))
      .catch(() => {});
  };
  useEffect(() => {
    countComments(shownAlbumId);
  }, [db, shownAlbumId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error)
    return (
      <main className="center">
        <p>Couldn't load today's album ({error}).</p>
      </main>
    );
  if (!albums) return <main className="center"></main>;

  const shownDate = openDate ?? date;
  const dayEntry = state.days[shownDate];
  const album = (dayEntry && byId.get(dayEntry.albumId)) || albumForDate(albums, shownDate);
  const todayAlbumId = (state.days[date] && byId.get(state.days[date].albumId)?.id) || albumForDate(albums, date).id;
  // An album rated earlier from All Albums shows that rating until it's rated on its day.
  const earlier = state.albumRatings?.[album.id];
  const entry = dayEntry?.heat === undefined && earlier ? { ...dayEntry, heat: earlier.heat } : dayEntry;

  // No first-run picker: Spotify unless chosen otherwise in Settings. Left unset in state so another
  // device's saved choice still syncs in (sync merge only fills missing fields).
  const provider = state.provider ?? "spotify";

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
  // Clearing a rating: drop the day's heat (review kept) and any rating from All Albums for that album,
  // since Today shows that one when the day has none.
  const clearRating = (d: string | null, albumId: string) =>
    setState((s) => {
      const days = { ...s.days };
      if (d && days[d]?.heat !== undefined) {
        const e = { ...days[d] };
        delete e.heat;
        days[d] = e;
      }
      const albumRatings = { ...s.albumRatings };
      delete albumRatings[albumId];
      return { ...s, days, albumRatings };
    });
  const catalogViewed = catalogAlbum ? byId.get(catalogAlbum) : undefined;
  // The scrolling element of the list screen: All Albums scrolls its own list (under a fixed search row),
  // Collection scrolls the whole main area.
  const listScroller = () => mainRef.current?.querySelector<HTMLElement>(".catalog-scroll") ?? mainRef.current;
  const openCatalogAlbum = (id: string) => {
    listScroll.current = listScroller()?.scrollTop ?? 0;
    setCatalogAlbum(id);
  };
  const viewedMovie = viewingMovie ? allMovies.find((m) => m.id === catalogMovie) : undefined;
  const openMovie = (id: string) => {
    listScroll.current = listScroller()?.scrollTop ?? 0;
    setCatalogMovie(id);
  };
  const closeMovie = () => {
    setCatalogMovie(null);
    requestAnimationFrame(() => listScroller()?.scrollTo?.({ top: listScroll.current }));
  };
  const closeCatalogAlbum = () => {
    setCatalogAlbum(null);
    requestAnimationFrame(() => listScroller()?.scrollTo?.({ top: listScroll.current }));
  };

  const streakDays = streak(state.days, date, state.movieDays, state.movieRatings);

  // Weekends: the day's movie (and its scene game) replaces the album on Today.
  const movie = tab === "today" ? movieForDate(movies, shownDate) : null;
  // a saved game for a different movie (the weekend order was reshuffled) doesn't carry over
  const savedMovieDay = movie ? state.movieDays?.[shownDate] : undefined;
  const movieDay = savedMovieDay?.movieId === movie?.id ? savedMovieDay : undefined;
  const movieRating = movie ? state.movieRatings?.[movie.id] : undefined;
  const showSceneGame = !!movie?.stills?.length && movieRating === undefined && !movieDay?.game?.result;
  const setMovieGame = (d: string, movieId: string, f: (g: GameState) => GameState) =>
    setState((s) => {
      const saved = s.movieDays?.[d];
      const e = saved?.movieId === movieId ? saved : { movieId };
      // a past weekend finished for the first time now (from the calendar) is late, as for albums
      const late = d !== date && !moviePlayed(e, d, s.movieRatings) ? { late: true } : {};
      return { ...s, movieDays: { ...s.movieDays, [d]: { ...e, ...late, game: f(e.game ?? newGame()) } } };
    });
  const rateMovie = (movieId: string, heat: number, review: string) =>
    setState((s) => ({
      ...s,
      movieRatings: { ...s.movieRatings, [movieId]: { heat, review: review || undefined, date: shownDate } },
    }));
  const clearMovieRating = (movieId: string) =>
    setState((s) => {
      const movieRatings = { ...s.movieRatings };
      delete movieRatings[movieId];
      return { ...s, movieRatings };
    });

  return (
    <UnitContext.Provider value={state.unit ?? defaultUnit()}>
      <div className={collectionSky ? `app theme-${collectionSky}` : "app"}>
        <div
          className={`backdrop${albumView && colors ? " tinted" : ""}`}
          aria-hidden="true"
          style={colors ? ({ "--c1": tint(colors[0]), "--c2": tint(colors[1], 0.26) } as CSSProperties) : undefined}
        />
        {collectionSky && <div className={`page-sky sky-${collectionSky}`} aria-hidden="true" />}
        <header className="topbar">
          <div className="topbar-title">
            {tab === "account" && (
              <button
                className="link back"
                onClick={() => {
                  setTab("collection");
                  setSettingsOpen(true);
                }}
                aria-label="Back to settings"
              >
                ←
              </button>
            )}
            {tab === "today" ? (
              <>
                {/* shuffled: undo (back to the album of the day) takes the calendar's place */}
                {shuffled && !movie ? (
                  <button className="cal-btn" aria-label="Undo shuffle" onClick={restore}>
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
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                      <path d="M3 3v5h5" />
                    </svg>
                  </button>
                ) : (
                  <CalendarButton onClick={() => setCalOpen(true)} />
                )}
                <FitDate key={shownDate} date={shownDate} />
              </>
            ) : viewingMovie ? (
              // a movie opened from All Movies or Profile: back on the left, its rank centered
              <>
                <button
                  className="cal-btn"
                  aria-label={tab === "movies" ? "Back to all movies" : "Back to profile"}
                  onClick={() => closeMovie()}
                >
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19 12H5M12 19l-7-7 7-7" />
                  </svg>
                </button>
                <span className="date rank-title" key={catalogMovie}>
                  <RankTitle item={viewedMovie} total={movies.length} />
                </span>
              </>
            ) : tab === "catalog" && viewingCatalogAlbum ? (
              // an album opened from All Albums: back to the list on the left, its rank centered
              <>
                <button className="cal-btn" aria-label="Back to all albums" onClick={() => closeCatalogAlbum()}>
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19 12H5M12 19l-7-7 7-7" />
                  </svg>
                </button>
                <span className="date rank-title" key={catalogAlbum}>
                  <RankTitle item={shownAlbum} total={albums.length} />
                </span>
              </>
            ) : tab === "collection" || tab === "catalog" || tab === "movies" ? (
              // like Today (an album opened from Your Albums too): calendar on the left, title centered between the
              // two buttons. On Profile itself the left button switches between albums and movies instead.
              <>
                {tab === "collection" && !viewingCatalogAlbum ? (
                  <button
                    className="cal-btn media-btn"
                    aria-label={
                      media === "albums" ? "Showing albums: switch to movies" : "Showing movies: switch to albums"
                    }
                    onClick={() => setMedia((m) => (m === "albums" ? "movies" : "albums"))}
                  >
                    <NavIcon kind={media === "albums" ? "music" : "movie"} />
                  </button>
                ) : (
                  <CalendarButton onClick={() => setCalOpen(true)} />
                )}
                <span className="date" key={tab}>
                  {tab === "catalog"
                    ? `All ${albums.length} Albums`
                    : tab === "movies"
                      ? `All ${movies.length} Movies`
                      : viewingCatalogAlbum
                        ? "Your Albums"
                        : TAB_LABEL[tab]}
                </span>
              </>
            ) : (
              <span className="date" key={tab}>
                {TAB_LABEL[tab]}
              </span>
            )}
          </div>
          {tab === "today" || tab === "catalog" || tab === "movies" || viewingCatalogAlbum || viewingMovie ? (
            // Today → Profile; All Albums and an album opened from Profile → back to Profile
            <button
              key="profile"
              className="menu-btn nav-btn"
              aria-label="Profile"
              onClick={() =>
                tab === "collection"
                  ? (closeCatalogAlbum(), closeMovie())
                  : (setTab("collection"), setCatalogAlbum(null), setCatalogMovie(null))
              }
            >
              <NavIcon kind="profile" />
            </button>
          ) : (
            <button
              key="today"
              className="menu-btn nav-btn"
              aria-label="Today"
              onClick={() => {
                setTab("today");
                setOpenDate(null);
                setCatalogAlbum(null);
                setCatalogMovie(null);
              }}
            >
              <NavIcon kind="today" />
            </button>
          )}
        </header>
        {page.spinner && <PageLoader />}
        <main
          className={`${viewingCatalogAlbum || viewingMovie ? "tab-today tab-catalog-album" : tab === "movies" ? "tab-catalog" : `tab-${tab}`}${page.hidden ? " page-loading" : ""}`}
          ref={mainRef}
        >
          {tab === "today" && movie && (
            <div className="today">
              {showSceneGame ? (
                <SceneGame
                  key={shownDate}
                  movie={movie}
                  titles={movieTitles.length ? movieTitles : movies}
                  game={movieDay?.game ?? newGame()}
                  onGuess={(g) => {
                    const next = play(movieDay?.game ?? newGame(), g, movie.id, SCENES);
                    if (next.result === "won" || next.result === "lost") setMovieResultFor(shownDate);
                    setMovieGame(shownDate, movie.id, (cur) => play(cur, g, movie.id, SCENES));
                  }}
                  onGiveUp={() => setMovieGame(shownDate, movie.id, giveUp)}
                  day={shownDate !== date ? monthDay(shownDate) : undefined}
                  theme={state.backdrop}
                />
              ) : (
                <MovieDetail
                  key={movie.id}
                  movie={movie}
                  entry={movieRating}
                  onRate={(h, r) => rateMovie(movie.id, h, r)}
                  onShare={
                    movieDay?.game?.result && movieDay.game.result !== "skipped"
                      ? () => share(movieShareText(dayNumber(shownDate), movieDay.game!, movie.id, SITE_URL))
                      : undefined
                  }
                  onClear={() => clearMovieRating(movie.id)}
                />
              )}
            </div>
          )}
          {tab === "today" && !movie && (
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
                  provider={provider}
                  onRate={(s, r) => (shuffled ? rateAlbum(shuffled.id, s, r) : rate(shownDate, album.id, s, r))}
                  onShare={() =>
                    share(
                      !shuffled && dayEntry?.game
                        ? shareText(dayNumber(shownDate), dayEntry.game, album.id)
                        : albumShareText((shuffled ?? album).id, todayAlbumId),
                    )
                  }
                  onShuffle={canShuffle ? shuffle : undefined}
                  onClear={() => (shuffled ? clearRating(null, shuffled.id) : clearRating(shownDate, album.id))}
                  onComments={db ? () => setCommentsFor((shuffled ?? album).id) : undefined}
                  commentCount={commentCounts[(shuffled ?? album).id]}
                />
              )}
            </div>
          )}
          {tab === "collection" && (
            <div hidden={viewingCatalogAlbum || viewingMovie}>
              <Collection
                key={media}
                state={state}
                byId={byId}
                todayDate={date}
                media={media}
                movies={allMovies}
                onOpen={openCatalogAlbum}
                onRushmore={(rushmore) => setState((s) => ({ ...s, rushmore }))}
                onMovieRushmore={(movieRushmore) => setState((s) => ({ ...s, movieRushmore }))}
                onBackdrop={(backdrop) => setState((s) => ({ ...s, backdrop }))}
                onOpenMovie={openMovie}
                onAllAlbums={() => setTab("catalog")}
                onAllMovies={() => setTab("movies")}
                onSettings={() => setSettingsOpen(true)}
                onCalendar={() => setCalOpen(true)}
              />
            </div>
          )}
          {tab === "catalog" && (
            <div hidden={viewingCatalogAlbum}>
              <Catalog
                albums={albums}
                community={communityAlbums}
                onOpen={openCatalogAlbum}
                onSuggest={(query) => setSuggest({ kind: "album", query })}
              />
            </div>
          )}
          {tab === "movies" && (
            <div hidden={viewingMovie}>
              <MovieCatalog
                movies={movies}
                community={communityMovies}
                onOpen={openMovie}
                onSuggest={(query) => setSuggest({ kind: "movie", query })}
              />
            </div>
          )}
          {viewedMovie && (
            <div className="today">
              <MovieDetail
                key={viewedMovie.id}
                movie={viewedMovie}
                entry={state.movieRatings?.[viewedMovie.id]}
                onRate={(h, r) => rateMovie(viewedMovie.id, h, r)}
                onClear={() => clearMovieRating(viewedMovie.id)}
              />
            </div>
          )}
          {viewingCatalogAlbum && catalogViewed && (
            <div className="today">
              <AlbumDetail
                album={catalogViewed}
                entry={catalogDay ? state.days[catalogDay] : state.albumRatings?.[catalogViewed.id]}
                provider={provider}
                onRate={(h, r) =>
                  catalogDay ? rate(catalogDay, catalogViewed.id, h, r) : rateAlbum(catalogViewed.id, h, r)
                }
                // same buttons as Today (shuffle is only for the day's album)
                onShare={() => share(albumShareText(catalogViewed.id, todayAlbumId))}
                onClear={() => clearRating(catalogDay, catalogViewed.id)}
                onComments={db ? () => setCommentsFor(catalogViewed.id) : undefined}
                commentCount={commentCounts[catalogViewed.id]}
              />
            </div>
          )}
          {tab === "account" && <AuthScreen onGoogle={() => googleSignIn(db)} />}
        </main>
        {settingsOpen && (
          <Sheet title="Settings" onClose={() => setSettingsOpen(false)}>
            <Settings
              state={state}
              onProvider={(provider) => setState((s) => ({ ...s, provider }))}
              onUnit={(unit) => setState((s) => ({ ...s, unit }))}
              account={account}
              onOpenAccount={() => {
                setSettingsOpen(false);
                setTab("account");
              }}
              onSignOut={async () => {
                const db = sync.current?.db;
                if (!db) return;
                const { signOut } = await import("./lib/account");
                await signOut(db);
                window.location.reload();
              }}
              onDeleteAccount={async () => {
                // delete the account (and its backed-up data) first, so the next sync can't restore it
                const db = sync.current?.db;
                if (db) {
                  const { deleteAccount } = await import("./lib/account");
                  await deleteAccount(db);
                }
                const fresh = { ...emptyState(), provider: state.provider };
                save(fresh);
                setState(fresh);
                setOpenDate(null);
                if (db) window.location.reload(); // start again with a new anonymous backup
              }}
            />
          </Sheet>
        )}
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
        {movie && movieResultFor === shownDate && movieDay?.game?.result && (
          <MovieResultSheet
            movie={movie}
            game={movieDay.game}
            onShare={() => share(movieShareText(dayNumber(shownDate), movieDay.game!, movie.id, SITE_URL))}
            onClose={() => setMovieResultFor(null)}
            theme={state.backdrop}
          />
        )}
        {commentsFor && (
          <CommentsSheet
            db={db}
            albumId={commentsFor}
            onClose={() => setCommentsFor(null)}
            onChange={() => countComments(commentsFor)}
            theme={state.backdrop}
            vars={albumTheme(colors)}
          />
        )}
        {suggest && (
          <SuggestSheet
            kind={suggest.kind}
            initialTitle={suggest.query}
            signedIn={!!account && !account.anonymous}
            db={db}
            items={
              suggest.kind === "album"
                ? [...byId.values()].map((a) => ({
                    id: a.id,
                    title: a.title,
                    creator: a.performer,
                    year: a.releaseYear,
                    rank: a.rank,
                  }))
                : allMovies.map((m) => ({ id: m.id, title: m.title, creator: m.director, year: m.year, rank: m.rank }))
            }
            onBuild={async (hit) => {
              if (!db) throw new Error("offline");
              const kind = suggest.kind;
              const item = await buildItem(db, kind, hit.id);
              setCommunity((c) =>
                kind === "album"
                  ? { ...c, albums: [item as Album, ...c.albums.filter((a) => a.id !== item.id)] }
                  : { ...c, movies: [item as Movie, ...c.movies.filter((m) => m.id !== item.id)] },
              );
              setSuggest(null);
              if (kind === "album") openCatalogAlbum(item.id);
              else openMovie(item.id);
            }}
            onOpenExisting={(id) => {
              setSuggest(null);
              if (suggest.kind === "album") openCatalogAlbum(id);
              else openMovie(id);
            }}
            onSignIn={() => {
              setSuggest(null);
              setTab("account");
            }}
            onClose={() => setSuggest(null)}
          />
        )}
        {calOpen && (
          <CalendarSheet
            albums={albums}
            byId={byId}
            days={state.days}
            today={date}
            shown={shownDate}
            streak={streakDays}
            movies={movies}
            movieDays={state.movieDays}
            movieRatings={state.movieRatings}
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
