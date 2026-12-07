import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { COLLECTION, routes } from "./test/fixtures";

const KEY = "albumADay.v2";

describe("App", () => {
  beforeEach(() => window.history.replaceState(null, "", "/?date=2026-12-03"));

  it("asks for a music provider on first run", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Apple Music" }));
    expect(JSON.parse(localStorage.getItem(KEY)!).provider).toBe("apple");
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

  it("navigates with the top-right menu", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    const menu = screen.getByRole("button", { name: "Menu" });
    fireEvent.click(menu);
    expect(container.querySelector(".menu")).toHaveClass("open");
    fireEvent.click(screen.getByRole("menuitem", { name: /Settings/ }));
    expect(container.querySelector(".topbar .date")).toHaveTextContent("Settings");
    expect(container.querySelector(".menu")).not.toHaveClass("open");
  });

  it("tints the background with the album's colors on Today, and the backdrop sky on Settings", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    const backdrop = container.querySelector(".backdrop") as HTMLElement;
    await waitFor(() => expect(backdrop).toHaveClass("tinted"));
    expect(backdrop.style.getPropertyValue("--c1")).toMatch(/^hsl\(/);
    const strip = container.querySelector(".status-tint") as HTMLElement;
    expect(strip.style.backgroundColor).not.toBe("rgb(17, 18, 20)"); // album color on Today
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Settings/ }));
    expect(backdrop).not.toHaveClass("tinted");
    const plain = container.querySelector(".status-tint") as HTMLElement;
    expect(plain).not.toBe(strip); // replaced, so iOS re-samples it
    expect(plain.style.backgroundColor).toBe("rgb(20, 16, 18)"); // Settings: the backdrop sky's top color
  });

  it("uses the backdrop sky's top color for the status bar on Collection", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    const strip = () => container.querySelector(".status-tint") as HTMLElement;
    await waitFor(() => expect(strip().style.backgroundColor).not.toBe("rgb(17, 18, 20)"));
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Collection/ }));
    expect(strip().style.backgroundColor).toBe("rgb(20, 16, 18)"); // default sunset sky
    expect(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content).toBe("#141012");
  });

  it("themes Settings with the backdrop's sky, like Collection", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {}, backdrop: "alpine" }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Settings/ }));
    expect(document.querySelector(".page-sky")).toHaveClass("sky-alpine");
    expect(document.querySelector(".app")).toHaveClass("theme-alpine");
  });

  it("opens Collection from the menu and goes to All Albums and back", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Collection/ }));
    expect(screen.getByRole("heading", { name: "Your Albums" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /All Albums/ }));
    expect(screen.getByRole("searchbox", { name: "Search albums" })).toBeInTheDocument();
    expect(screen.getByText("All 3 Albums")).toBeInTheDocument(); // title counts the catalogue
    expect(document.querySelector(".page-sky")).toHaveClass("sky-sunset"); // themed like Collection
    expect(document.querySelector(".app")).toHaveClass("theme-sunset");
    fireEvent.click(screen.getByRole("button", { name: "Back to collection" }));
    expect(screen.getByRole("heading", { name: "Your Albums" })).toBeInTheDocument();
  });

  it("saves the Mount Rushmore and backdrop", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.change(screen.getByRole("slider"), { target: { value: "70" } }); // rate today's album first
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Collection/ }));
    fireEvent.click(screen.getByRole("button", { name: "Choose favorite 1" }));
    fireEvent.click(screen.getByText("Loose", { selector: ".pick-title" }));
    fireEvent.click(screen.getByRole("button", { name: "Customize" }));
    fireEvent.click(screen.getByRole("button", { name: /Night Sky/ }));
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.rushmore).toEqual(["a2", null, null, null]);
    expect(saved.backdrop).toBe("night");
  });

  it("fills the Collection page with the backdrop's sky and tints the status bar to match", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {}, backdrop: "night" }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    expect(container.querySelector(".page-sky")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Collection/ }));
    expect(container.querySelector(".page-sky")).toHaveClass("sky-night");
    expect(container.querySelector(".topbar .date")).toBeNull(); // no "Collection" title
    expect(container.querySelector(".status-tint")).toHaveStyle({ backgroundColor: "#0f1130" });
  });

  it("opens and rates any album from All Albums, and goes back to the list with the search kept", async () => {
    routes["collection.json"] = COLLECTION.map((a) =>
      a.id === "a3" ? { ...a, blurb: "Gwen Stefani's breakup record." } : a,
    );
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Collection/ }));
    fireEvent.click(screen.getByRole("button", { name: /All Albums/ }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "tragic" } });
    fireEvent.click(screen.getByRole("button", { name: /Tragic Kingdom/ }));
    expect(screen.getByRole("heading", { name: "Tragic Kingdom" })).toBeInTheDocument();
    // never this user's album of the day, but its blurb is there already
    expect(await screen.findByText("Gwen Stefani's breakup record.")).toBeInTheDocument();
    // any album can be rated, even if it was never this user's album of the day
    fireEvent.change(screen.getByRole("slider"), { target: { value: "82" } });
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.albumRatings.a3).toMatchObject({ heat: 82, date: "2026-12-03" });
    fireEvent.click(screen.getByRole("button", { name: "Back to all albums" }));
    expect(screen.getByRole("searchbox")).toHaveValue("tragic");
    fireEvent.click(screen.getByRole("button", { name: "Back to collection" }));
    expect(document.querySelector(".cf-card")).toHaveAttribute("aria-label", "Tragic Kingdom"); // now in Your Albums
  });

  it("lets you rate an album from All Albums that was already your album of the day", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Collection/ }));
    fireEvent.click(screen.getByRole("button", { name: /All Albums/ }));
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
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Collection/ }));
    fireEvent.click(document.querySelector(".cf-card")!);
    expect(screen.getByRole("heading", { name: "Tragic Kingdom" })).toBeInTheDocument();
    expect(screen.getByRole("slider")).toHaveValue("70");
    fireEvent.click(screen.getByRole("button", { name: "Back to collection" }));
    expect(screen.getByRole("heading", { name: "Your Albums" })).toBeInTheDocument();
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
    expect(screen.getByRole("img", { name: "1-day streak" })).toBeInTheDocument();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Share your result" }));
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
    render(<App />);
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
    fireEvent.click(screen.getByRole("button", { name: "Restore the album of the day" }));
    expect(await screen.findByRole("heading", { name: "Loose" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore the album of the day" })).toBeNull();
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
    expect(screen.getByRole("img", { name: "0-day streak" })).toBeInTheDocument(); // late days don't count
  });
});
