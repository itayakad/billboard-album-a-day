import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { resetReady, splashLeaving } from "./lib/splash";
import { COLLECTION, MOVIES, MOVIE_TITLES, routes } from "./test/fixtures";

const KEY = "albumADay.v2";

describe("App", () => {
  beforeEach(() => window.history.replaceState(null, "", "/?date=2026-12-03"));

  it("skips the provider picker and uses Spotify by default", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: "Profile" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apple Music" })).toBeNull();
    expect(JSON.parse(localStorage.getItem(KEY)!).provider).toBeUndefined();
  });

  it("shows the day's album and records the visit", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", unit: "F", days: {} }));
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Loose" })).toBeInTheDocument();
    expect(screen.getByTitle("Thursday, December 3rd")).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!).days["2026-12-03"]).toEqual({ albumId: "a2" }));
  });

  it("saves a heat rating", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.change(screen.getByRole("slider"), { target: { value: "88" } });
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!).days["2026-12-03"].heat).toBe(88));
  });

  it("clears a rating, from the day and from All Albums", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 2,
        provider: "spotify",
        days: {},
        albumRatings: { a2: { heat: 30, date: "2026-11-01" } },
      }),
    );
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.change(screen.getByRole("slider"), { target: { value: "88" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear rating" }));
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(KEY)!);
      expect(saved.days["2026-12-03"].heat).toBeUndefined();
      expect(saved.albumRatings.a2).toBeUndefined();
    });
    expect(screen.getByRole("button", { name: "Clear rating" })).toBeDisabled();
  });

  it("tints the background with the album's colors on Today, and the backdrop sky on Settings", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    const backdrop = container.querySelector(".backdrop") as HTMLElement;
    await waitFor(() => expect(backdrop).toHaveClass("tinted"));
    expect(backdrop.style.getPropertyValue("--c1")).toMatch(/^hsl\(/);
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(backdrop).not.toHaveClass("tinted");
    expect(container.querySelector(".page-sky")).toHaveClass("sky-sunset"); // Settings: the backdrop sky
  });

  it("shows Profile with no title: the Albums / Movies switch on top, the Settings gear beside Customize", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(container.querySelector(".topbar .date")).toBeNull(); // no "Profile" title
    expect(container.querySelector(".topbar .cal-btn")).toBeNull(); // nothing on the left
    expect(container.querySelector(".topbar [role=tablist]")).toHaveAccessibleName("Profile media");
    expect(container.querySelector(".col-buttons")).toContainElement(screen.getByRole("button", { name: "Settings" }));
    expect(container.querySelector(".topbar")).not.toContainElement(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("button", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    const media = screen.getByRole("tablist", { name: "Profile media" });
    expect(within(media).getByRole("tab", { name: "Albums" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(media).getByRole("tab", { name: "Movies" }));
    // movies: two empty poster spots, no mountains
    expect(screen.getByText("Movies you rate collect here.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Choose favorite movie/ })).toHaveLength(2);
    expect(container.querySelector(".rm-peak")).toBeNull();
    fireEvent.click(
      within(screen.getByRole("tablist", { name: "Profile media" })).getByRole("tab", { name: "Albums" }),
    );
    expect(screen.getAllByRole("button", { name: /Choose favorite \d/ })).toHaveLength(4);
  });

  it("has no menu: Profile from Today, Today from everywhere else, Settings via the Profile gear", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(container.querySelector(".collection")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    // Settings slides up over Profile, like Customize
    const sheet = screen.getByRole("dialog", { name: "Settings" });
    expect(sheet.querySelector(".settings")).not.toBeNull();
    expect(screen.getByRole("tablist", { name: "Profile media" })).toBeInTheDocument(); // on Profile, under the sheet
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull();
    expect(container.querySelector(".collection")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(await screen.findByRole("heading", { name: "Loose" })).toBeInTheDocument();
  });

  it("swaps in a new Today button rather than reusing the focused Profile button", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    const profile = screen.getByRole("button", { name: "Profile" });
    profile.focus();
    fireEvent.click(profile);
    const today = screen.getByRole("button", { name: "Today" });
    expect(today).not.toBe(profile);
    expect(today).not.toHaveFocus(); // no focus ring carried over to the new screen
  });

  it("Delete account erases this device's ratings (keeping the music provider)", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ version: 2, provider: "apple", days: { "2026-12-02": { albumId: "a1", heat: 80 } } }),
    );
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!).days).toEqual({}));
    expect(JSON.parse(localStorage.getItem(KEY)!).provider).toBe("apple");
  });

  it("draws no status-bar color strip (the page runs under the translucent status bar)", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(container.querySelector(".status-tint")).toBeNull();
    // iOS colors its fade under the status bar from the page background: the sky's top color
    expect(document.documentElement.style.backgroundColor).toBe("rgb(176, 74, 40)");
  });

  it("colors the area under the status bar with the splash while it shows", async () => {
    resetReady();
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    expect(document.documentElement.style.backgroundColor).toBe("rgb(2, 3, 26)");
    act(() => splashLeaving());
    expect(document.documentElement.style.backgroundColor).not.toBe("rgb(2, 3, 26)");
  });

  it("themes Settings with the backdrop's sky, like Collection", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {}, backdrop: "alpine" }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(document.querySelector(".page-sky")).toHaveClass("sky-alpine");
    expect(document.querySelector(".app")).toHaveClass("theme-alpine");
  });

  it("switches between Today, Browse and Profile from the tab bar", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    expect(screen.getByRole("button", { name: "Today" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Browse" }));
    expect(screen.getByRole("searchbox", { name: "Search albums" })).toBeInTheDocument();
    expect(document.querySelector(".topbar .date")).toBeNull(); // no "Browse" title
    expect(document.querySelector(".topbar [role=tablist]")).toHaveAccessibleName("Browse"); // its switch instead
    expect(document.querySelector(".page-sky")).toHaveClass("sky-sunset"); // themed like Profile
    expect(document.querySelector(".app")).toHaveClass("theme-sunset");
    expect(document.querySelector(".topbar .cal-btn")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(document.querySelector(".collection")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(screen.getByRole("heading", { name: "Loose" })).toBeInTheDocument();
  });

  it("tapping the current tab again goes back to its root (closes an open album)", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Browse" }));
    fireEvent.click(screen.getByRole("button", { name: /Tragic Kingdom/ }));
    expect(screen.getByRole("heading", { name: "Tragic Kingdom" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Browse" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Browse" }));
    expect(screen.getByRole("searchbox", { name: "Search albums" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Back to all albums" })).toBeNull();
  });

  it("opens Movies from Browse, opens a movie and goes back", async () => {
    routes["movies.json"] = MOVIES;
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Browse" }));
    fireEvent.click(screen.getByRole("tab", { name: "Movies" }));
    expect(screen.getByRole("searchbox", { name: "Search movies" })).toBeInTheDocument();
    await screen.findByRole("button", { name: /The Dark Knight/ });
    expect(document.querySelector(".backdrop.tinted")).toBeNull(); // the list keeps the sky
    fireEvent.click(screen.getByRole("button", { name: /The Dark Knight/ }));
    expect(screen.getByRole("button", { name: "Back to all movies" })).toBeInTheDocument();
    expect(document.querySelector(".backdrop.tinted")).not.toBeNull(); // the poster's colors
    expect(document.querySelector(".rank-title")).toHaveTextContent("No. 1 of 1");
    fireEvent.click(screen.getByRole("button", { name: "Back to all movies" }));
    expect(screen.getByRole("searchbox", { name: "Search movies" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(document.querySelector(".collection")).not.toBeNull();
    delete routes["movies.json"];
  });

  it("saves the Mount Rushmore and backdrop", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.change(screen.getByRole("slider"), { target: { value: "70" } }); // rate today's album first
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose favorite 1" }));
    fireEvent.click(screen.getByText("Loose", { selector: ".pick-title" }));
    fireEvent.click(screen.getByRole("button", { name: "Customize" }));
    fireEvent.click(screen.getByRole("button", { name: /Night Sky/ }));
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.rushmore).toEqual(["a2", null, null, null]);
    expect(saved.backdrop).toBe("night");
  });

  it("fills the Collection page with the backdrop's sky", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {}, backdrop: "night" }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    expect(container.querySelector(".page-sky")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(container.querySelector(".page-sky")).toHaveClass("sky-night");
    expect(screen.getByRole("tablist", { name: "Profile media" })).toBeInTheDocument();
  });

  it("opens and rates any album from All Albums, and goes back to the list with the search kept", async () => {
    routes["collection.json"] = COLLECTION.map((a) =>
      a.id === "a3" ? { ...a, blurb: "Gwen Stefani's breakup record." } : a,
    );
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Browse" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "tragic" } });
    fireEvent.click(screen.getByRole("button", { name: /Tragic Kingdom/ }));
    expect(screen.getByRole("heading", { name: "Tragic Kingdom" })).toBeInTheDocument();
    // the header shows its rank, with a back button
    expect(document.querySelector(".topbar .rank-title")).toHaveTextContent("No. 99 of 3");
    // centered: back button on the left, a same-width empty slot on the right
    expect(document.querySelector(".topbar .rank-title + .topbar-slot")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Calendar" })).toBeNull(); // back button in its place
    expect(screen.getByRole("button", { name: "Clear rating" })).toBeInTheDocument(); // Today's buttons too
    // never this user's album of the day, but its blurb is there already
    expect(await screen.findByText("Gwen Stefani's breakup record.")).toBeInTheDocument();
    // any album can be rated, even if it was never this user's album of the day
    fireEvent.change(screen.getByRole("slider"), { target: { value: "82" } });
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.albumRatings.a3).toMatchObject({ heat: 82, date: "2026-12-03" });
    fireEvent.click(screen.getByRole("button", { name: "Back to all albums" }));
    expect(screen.getByRole("searchbox")).toHaveValue("tragic"); // the list kept its search
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(document.querySelector(".cf-card")).toHaveAttribute("aria-label", "Tragic Kingdom"); // now in Your Albums
  });

  it("lets you rate an album from All Albums that was already your album of the day", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Browse" }));
    fireEvent.click(screen.getByRole("button", { name: /Loose/ }));
    fireEvent.change(screen.getByRole("slider"), { target: { value: "55" } });
    expect(JSON.parse(localStorage.getItem(KEY)!).days["2026-12-03"].heat).toBe(55);
  });

  it("shows a rating given earlier from All Albums when that album becomes the album of the day", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 2,
        provider: "spotify",
        days: {},
        albumRatings: { a2: { heat: 64, date: "2026-12-01" } },
      }),
    );
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    expect(screen.getByRole("slider")).toHaveValue("64");
  });

  it("opens the tapped album from Your Albums (not today's) and goes back to Collection", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 2,
        provider: "spotify",
        days: {},
        albumRatings: { a3: { heat: 70, date: "2026-12-03" } }, // rated from All Albums
      }),
    );
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    fireEvent.click(document.querySelector(".cf-card")!);
    expect(screen.getByRole("heading", { name: "Tragic Kingdom" })).toBeInTheDocument();
    expect(screen.getByRole("slider")).toHaveValue("70");
    // pushed page: back to Profile on the left, the album's rank as the title
    expect(document.querySelector(".topbar .rank-title")).toHaveTextContent(/No\. \d+ of 3/);
    fireEvent.click(screen.getByRole("button", { name: "Back to profile" }));
    expect(document.querySelector(".collection")).not.toBeNull();
  });

  it("hides the day's album behind the snippet game until it's guessed, then shows the score", async () => {
    routes["collection.json"] = COLLECTION.map((a) =>
      a.id === "a2" ? { ...a, preview: { source: "itunes", track: "Promiscuous", url: "https://clip" } } : a,
    );
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    expect(await screen.findByText("Name today's album")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Loose" })).toBeNull();
    expect(screen.queryByText("Loose")).toBeNull(); // not in the menu either
    expect(document.querySelector(".backdrop.tinted")).not.toBeNull(); // the album's colors show during the game
    fireEvent.change(screen.getByLabelText("Guess the album"), { target: { value: "tragic" } });
    fireEvent.click(screen.getByRole("option", { name: /Tragic Kingdom/ }));
    expect(screen.getByText("✗ Tragic Kingdom — No Doubt")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Guess the album"), { target: { value: "loose" } });
    fireEvent.click(screen.getByRole("option", { name: /Loose/ }));
    // the result sheet slides up: score, squares, share
    const sheet = await screen.findByRole("dialog", { name: "Got it in 2!" });
    expect(within(sheet).getByRole("button", { name: "Share your result" })).toBeInTheDocument();
    fireEvent.click(document.querySelector(".sheet-scrim")!); // tap outside to close
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("heading", { name: "Loose" })).toBeInTheDocument();
    expect(screen.queryByText(/2\/6/)).toBeNull(); // score isn't shown, only shared
    fireEvent.click(screen.getByRole("button", { name: "Calendar" }));
    expect(
      within(screen.getByRole("dialog", { name: "Calendar" })).getByRole("img", { name: "1-day streak" }),
    ).toBeInTheDocument();
    fireEvent.click(document.querySelector(".sheet-scrim")!);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(await screen.findByRole("button", { name: "Copied!" })).toBeInTheDocument();
    expect(writeText.mock.calls[0][0]).toMatch(/^Album a Day #2 🎧 2\/6\n🟥🟩\nhttps:/);
    expect(document.querySelector(".backdrop.tinted")).not.toBeNull();
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(KEY)!).days["2026-12-03"].game).toEqual({
        guesses: ["a3", "a2"],
        result: "won",
      }),
    );
  });

  it("skips the game with Just show me the album", async () => {
    routes["collection.json"] = COLLECTION.map((a) =>
      a.id === "a2" ? { ...a, preview: { source: "itunes", track: "t", url: "https://clip" } } : a,
    );
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Just show me the album" }));
    expect(await screen.findByRole("heading", { name: "Loose" })).toBeInTheDocument();
  });

  it("shuffles Today to a different genre after the game, rates it on the side, and restores", async () => {
    routes["collection.json"] = COLLECTION.map((a) => ({ ...a, genre: a.id === "a2" ? "Pop" : "Rock" }));
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Shuffle to a different genre" }));
    // Pop -> Rock is 3 steps: a1 or a3 (a1 isn't in history; a3 isn't either)
    const shown = await screen.findByRole("heading", { name: /Tattoo You|Tragic Kingdom/ });
    const id = shown.textContent === "Tattoo You" ? "a1" : "a3";
    fireEvent.change(screen.getByRole("slider"), { target: { value: "70" } });
    await waitFor(() => {
      const s = JSON.parse(localStorage.getItem(KEY)!);
      expect(s.albumRatings[id].heat).toBe(70);
      expect(s.days["2026-12-03"]).toMatchObject({ albumId: "a2", shuffle: { shownId: id, seen: [id] } });
      expect(s.days["2026-12-03"].heat).toBeUndefined();
    });
    // shuffle stays shuffle; the calendar stays on the left and undo appears on the right of the top bar
    expect(screen.getByRole("button", { name: "Shuffle to a different genre" })).toBeInTheDocument();
    const bar = [...container.querySelectorAll(".topbar-title > *")];
    expect(bar[0]).toHaveAccessibleName("Calendar");
    expect(bar[1]).toHaveClass("date");
    expect(bar[2]).toHaveAccessibleName("Undo shuffle");
    fireEvent.click(screen.getByRole("button", { name: "Shuffle to a different genre" }));
    await screen.findByRole("heading", { name: /Tattoo You|Tragic Kingdom/ });
    fireEvent.click(screen.getByRole("button", { name: "Undo shuffle" }));
    expect(await screen.findByRole("heading", { name: "Loose" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo shuffle" })).toBeNull();
    expect(screen.getByRole("button", { name: "Calendar" })).toBeInTheDocument();
    expect(container.querySelector(".topbar-title > .topbar-slot")).not.toBeNull(); // keeps the date centered
  });

  it("doesn't offer Shuffle until the game is done", async () => {
    routes["collection.json"] = COLLECTION.map((a) =>
      a.id === "a2" ? { ...a, preview: { source: "itunes", track: "t", url: "https://clip" } } : a,
    );
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByText("Name today's album");
    expect(screen.queryByRole("button", { name: "Shuffle to a different genre" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Just show me the album" }));
    expect(await screen.findByRole("button", { name: "Shuffle to a different genre" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Calendar" }));
    expect(screen.getByRole("img", { name: "0-day streak" })).toBeInTheDocument(); // skipped: shown at 0
  });

  it("opens a past day from the calendar and marks it late when finished there", async () => {
    window.history.replaceState(null, "", "/?date=2026-12-04");
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    expect((await screen.findAllByText("Friday, December 4th")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Calendar" }));
    fireEvent.click(screen.getByRole("button", { name: "2026-12-02, missed" }));
    expect((await screen.findAllByText("Wednesday, December 2nd")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Back to today" })).toBeNull(); // the calendar gets you back
    fireEvent.change(screen.getByRole("slider"), { target: { value: "60" } });
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(KEY)!).days["2026-12-02"]).toMatchObject({ heat: 60, late: true }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Calendar" }));
    expect(screen.getByRole("img", { name: "0-day streak" })).toBeInTheDocument(); // late days don't count
  });

  describe("weekends", () => {
    beforeEach(() => {
      routes["movies.json"] = MOVIES;
      routes["movie_titles.json"] = MOVIE_TITLES;
      window.history.replaceState(null, "", "/?date=2026-12-05");
    });

    it("plays the scene game, then shows the movie and saves its rating for Profile", async () => {
      localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
      render(<App />);
      expect(await screen.findByText("Name today's movie")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Skip (next scene)" }));
      fireEvent.change(screen.getByRole("searchbox", { name: "Guess the movie" }), {
        target: { value: "dark knight" },
      });
      fireEvent.click(screen.getByRole("option", { name: "The Dark Knight 2008" }));
      // the result sheet slides up; closing it shows the movie
      expect(await screen.findByText("Got it in 2!")).toBeInTheDocument();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(await screen.findByRole("heading", { name: "The Dark Knight", level: 2 })).toBeInTheDocument();
      const saved = JSON.parse(localStorage.getItem(KEY)!);
      expect(saved.movieDays["2026-12-05"]).toEqual({ movieId: "m1", game: { guesses: [null, "m1"], result: "won" } });
      fireEvent.change(screen.getByRole("slider"), { target: { value: "88" } });
      await waitFor(() =>
        expect(JSON.parse(localStorage.getItem(KEY)!).movieRatings.m1).toEqual({ heat: 88, date: "2026-12-05" }),
      );
    });

    it("shows the album on weekends when there's no movie data", async () => {
      delete routes["movies.json"];
      localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
      render(<App />);
      await screen.findByRole("button", { name: "Profile" });
      expect(screen.queryByText("Name today's movie")).toBeNull();
    });
  });
});
