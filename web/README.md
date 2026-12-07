# Album a Day: web app

React 19 + Vite 7 + TypeScript. Fully static: no backend, no accounts. Data comes from JSON files in
`public/` (see [`../scripts/README.md`](../scripts/README.md)); user data lives in `localStorage`.

```sh
npm install
npm run dev        # http://localhost:5173 (?date=YYYY-MM-DD to view any day)
npm test           # Vitest, once (npm run test:watch to keep running)
npm run check      # typecheck + ESLint + Prettier check + tests (what CI runs)
npm run format     # apply Prettier
npm run build      # type-check + build to dist/
```

`vite.config.ts` uses `base: "./"` so the build works under the GitHub Pages sub-path.

## Layout

```
src/
  main.tsx              entry: app height tracking, auto-update
  App.tsx               top bar + menu, tab state, loads albums (loadAlbums), routes to screens
  types.ts              Album, DayEntry, AppState, PROVIDERS (link builders)
  styles.css            all styles (see "CSS" below)
  components/
    CalendarSheet.tsx   calendar (top-left button): every day since Dec 2, cover or heat per day, opens past days
    ResultSheet.tsx     slides up when the game ends (won / out of tries): score, squares, Share, full clip playing
    SnippetGame.tsx     Today, before the reveal: play a clip, guess the album (1→16s), skip or give up
    AlbumDetail.tsx     cover (links to the chosen provider) + title + heat slider + InfoPanels
    InfoPanels.tsx      swipeable carousel: 6-stat grid ↔ AI blurb with "Learn More"
    HeatSlider.tsx      cold→hot rating slider (emoji thumb); also exports HeatChip
    Collection.tsx      Mount Rushmore (4 favorites on a chosen backdrop) + "Your Albums" cover flow
    Rushmore.tsx        the four covers on the ridge; Backdrop.tsx draws the 4 SVG scenes
    CoverFlow.tsx       swipeable covers (tilt math in lib/coverflow.ts)
    Catalog.tsx         "All Albums": the full catalogue with search and sort
    Sheet.tsx           bottom sheet used by the Collection pickers
    Settings.tsx        provider, temperature unit, export/import, reset
    ProviderPicker.tsx  first-run choice: Spotify or Apple Music
    ProviderLogo.tsx    SVG logos for the cover badge
  lib/
    calendar.ts         month grids, "Dec 6th" dates, which days open
    game.ts             snippet game rules: clip lengths, guesses, win/lose, when to show it
    player.ts           the one shared audio element (the clip keeps playing into the result sheet)
    preview.ts          clip URL for an album (stored iTunes URL, or fresh from Deezer via JSONP)
    share.ts            streak + Wordle-style share text for the game result (share sheet / clipboard)
    shuffle.ts          genre spectrum + pickShuffle(): Today's Shuffle shows an album in a far-off genre
    schedule.ts         EPOCH, today(), albumForDate(), date formatting
    storage.ts          localStorage load/save/migrate, export/import
    supabase.ts         Supabase URL + publishable key, lazy client (session in localStorage "albumADay.auth")
    sync.ts             backup to Supabase: anonymous sign-in, merge (local wins), debounced delta upserts;
                        loaded with dynamic import from App.tsx, off in tests. localStorage stays the source of truth
    heat.ts             heat tiers, emoji, colors, gradient
    units.ts            °F/°C display of heat, default by locale, UnitContext
    viewport.ts         --app-h from the visible height; .standalone class for Home Screen mode
    statusTint.ts       status bar / Dynamic Island color
    autoUpdate.ts       reloads into a new deploy (compares version.json build ids)
    runtime.ts          formatRuntime(): album length text for the Length stat ("1 hr 12 min")
    colors.ts           tint(): cover color made safe behind white text
    collection.ts       rated/discovered albums, sorting, catalogue search, Rushmore slots, backdrop list
    data.ts             dataUrl() (data file URLs versioned by build id), loadAlbums(): fetches collection.json
  test/
    setup.ts            jest-dom matchers, cleanup, fresh localStorage + fake fetch per test
    fixtures.ts         sample albums and the fake fetch (`routes`: URL substring → JSON)
```

Every `.ts`/`.tsx` with logic has a `*.test.ts(x)` next to it.

## Key concepts

**Schedule.** `albumForDate(albums, date)` = `albums[(days since EPOCH) mod albums.length]`, with
`EPOCH = "2026-12-02"`. `collection.json` is pre-shuffled, so everyone gets the same album on the same _local_
calendar date. Changing `EPOCH`, the file order or its length changes everyone's album.

**User state** (`localStorage["albumADay.v2"]`):

```ts
{ version: 2, provider?: "spotify" | "apple", unit?: "F" | "C",
  days: { "YYYY-MM-DD": { albumId, heat?: 0-100, review?: string } },
  albumRatings?: { [albumId]: { heat, review?, date } },   // rated from All Albums, not on its day
  rushmore?: (albumId | null)[4], backdrop?: "sunset" | "night" | "retro" | "alpine" }
```

A day is recorded when the user opens the app that day; `heat` is added once they rate it. `load()` migrates old 1–5 star ratings to heat. Keep this
shape backward compatible: there is no server copy, and changing it carelessly wipes people's history.
Export/Import in Settings is the only backup.

**Heat.** Ratings are stored as integers 0–100 and only converted for display:
15°F–115°F (`15 + heat`) or −10°C–50°C (`−10 + heat × 0.6`), whole degrees (`lib/units.ts`). Tiers
(🥶 ❄️ 😐 ☀️ 🔥 🌋) and colors come from `lib/heat.ts`. The slider thumb shows 🌡️ until first rated.

**Info panels** (swipe): About (blurb), then Stats (Model Rank, Peak / Tracks, Length / Genre, Most Popular Song), then Chart Run (ChartRun.tsx sparkline).
Albums come from `loadAlbums()` (`lib/data.ts`), which fetches `collection.json`: every album with all
its data (written by the scripts in `scripts/`). Tracks and chart span are `album.stats`, the song is
`album.topSong`. Missing data shows "–".

**Collection.** "Your Albums" are the albums the user has rated, on their day (up to today) or from
All Albums (`albumRatings`), one entry per album with its latest rating. The Mount Rushmore picks come only from those; an album can
sit in one slot.
"All Albums" lists the whole catalogue (including upcoming albums). Tapping one opens the same album view
as Today (stats + blurb panel), and any album can be rated there. Its blurb is always shown. If it was one
of the user's days, the rating goes on that day; otherwise it goes in `albumRatings`. When an
album rated from All Albums later comes up as the album of the day, Today shows that rating until it's
re-rated.
Every album has all its data up front (see `scripts/README.md`), so nothing is filled in later.

**Blurb.** `album.blurb` (and `album.blurbSource` for Learn More), for Today or an album opened from Your
Albums / All Albums. An album without one has no second panel and no dots.

**Tinted background.** On Today, a fixed `.backdrop` layer behind the page shows a radial glow of the
shown album's two cover colors (`album.colors`). `tint()` keeps the hue but clamps lightness to a dark
band so white text always reads; the colors are registered with `@property` so they fade smoothly
when the album changes. Stat cards and the blurb panel turn translucent while tinted. Other tabs, and
albums without artwork, fall back to the plain dark background.

**Status bar color.** Since Safari 26, iOS colors the status bar / Dynamic Island area by sampling the
page: a full-width `position: fixed` element at the top with a solid `background-color`, else the
page background. The glow is a gradient, so `App` renders a thin `.status-tint` strip in the glow's
top color, and `lib/statusTint.ts` mirrors that color onto `<html>` (not `<body>`, whose background
would paint over the glow) and the `theme-color` meta. The glow is solid along its top edge so the
strip blends in.

**Auto-update.** Each build writes `dist/version.json` with a build id that is also baked into the
bundle. When the app opens or regains focus it fetches `version.json` (no-store); if the ids differ it
refreshes the cached page and reloads. This is what keeps iPhone Home Screen installs current.

## Layout rules

- **The Today screen never scrolls** at any size (Collection and All Albums scroll). The cover's
  width is derived from the available height, and the stats/blurb box flexes to fill what's left.
- The stats grid and the blurb panel are always exactly the same size, so swiping doesn't jump.
- Phone layout is `max-width: 640px`, with an extra compact tier at `max-height: 720px` (iPhone SE).
- **iOS Home Screen:** `index.html` uses an _opaque_ status bar (`apple-mobile-web-app-status-bar-style`
  = `black`). With `black-translucent`, iOS 26+ reports a viewport shorter than the screen and stops
  drawing at that edge (WebKit 301108 / 301994), which cut off the bottom. Don't switch back to
  translucent in `index.html` until `preview.html` (same app, `black-translucent`, its own
  `manifest-preview.webmanifest`; issue #23) has been checked on a real iPhone Home Screen. In that mode
  `<html>` gets `.translucent`, the tint strip is hidden and `--app-h` uses the screen height in portrait.
  Both pages link a web manifest and icons in `public/icons/`. `lib/viewport.ts` sets `--app-h` from the visible height; use `var(--app-h, 100dvh)`
  rather than `100dvh`. iOS reads the status-bar setting when the app is added, so testing a change to it
  means re-adding the app to the Home Screen.

## CSS

`styles.css` is one file that has grown by appending overrides, so **later rules win** and many use
`!important`. When changing something, search for every rule that targets the selector, and check the
`@media (max-width: 640px)` and `(max-height: 720px)` blocks. Add new overrides at the end with a short
comment saying what they're for.

## Tests

Vitest (configured in `vite.config.ts`, jsdom environment) with Testing Library. Tests live next to
the code as `Name.test.ts(x)`. `fetch` is faked for every test from `test/fixtures.ts`: set
`routes["collection.json"] = ...` to serve a file (`COLLECTION` is the default), and anything unlisted
returns 404. Use `?date=` via `window.history.replaceState` to pin the day in `App` tests.

Tests can't check layout (no real CSS in jsdom), so also do the browser check below.

## Checking a change

Look at it on the dev server at three sizes, at least for anything on the Today screen: iPhone SE
(375×667), a standard iPhone (390×844) and desktop (1280×720). Confirm nothing scrolls, nothing is
clipped, and the stats and blurb panels match in size. Chrome device mode doesn't reproduce iOS safe
areas or Home Screen mode, so bottom-edge issues need a real phone.
