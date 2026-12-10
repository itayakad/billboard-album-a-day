import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS } from "../test/fixtures";
import type { AppState } from "../types";
import { Collection } from "./Collection";

const byId = new Map(ALBUMS.map((a) => [a.id, a]));
const STATE: AppState = {
  version: 2,
  days: {
    "2026-12-02": { albumId: "a1", heat: 90 },
    "2026-12-03": { albumId: "a2", heat: 30 },
    "2026-12-04": { albumId: "a3" }, // seen but not rated: not in Your Albums
    "2026-12-09": { albumId: "a3", heat: 80 }, // future day
  },
};

function setup(state: AppState = STATE) {
  const props = {
    onOpen: vi.fn(),
    onRushmore: vi.fn(),
    onBackdrop: vi.fn(),
    onAllAlbums: vi.fn(),
    onSettings: vi.fn(),
    onCalendar: vi.fn(),
  };
  const r = render(<Collection state={state} byId={byId} todayDate="2026-12-04" {...props} />);
  return { ...r, ...props };
}

describe("Collection", () => {
  it("draws the sky (sun, moon, clouds) in its own layer, so CSS can lift it above the GOAT covers", () => {
    const { container } = setup({ ...STATE, backdrop: "retro" });
    expect(container.querySelector(".collection")).toHaveClass("theme-retro");
    expect(container.querySelector(".hero-sky .layer-sky .sky-art")).not.toBeNull();
  });

  it("keeps the sky outside the swipeable hero, with only the land inside it", () => {
    const { container } = setup();
    expect(container.querySelector(".hero-sky > .layer-sky")).not.toBeNull();
    expect(container.querySelector(".hero-panels .layer-land")).not.toBeNull();
    expect(container.querySelector(".hero-panels .layer-sky")).toBeNull();
  });

  it("shows only rated albums, newest first, with the current one captioned", () => {
    const { container } = setup();
    const covers = [...container.querySelectorAll(".cf-card")].map((c) => c.getAttribute("aria-label"));
    expect(covers).toEqual(["Loose", "Tattoo You"]);
    expect(container.querySelector(".col-album")).toHaveTextContent("Tattoo You"); // starts in the middle
    expect(container.querySelector(".col-caption .heat-chip")).toBeInTheDocument();
  });

  it("opens the album when the center cover is tapped", () => {
    const { container, onOpen } = setup();
    fireEvent.click(container.querySelectorAll(".cf-card")[1]); // the middle one is centered
    expect(onOpen).toHaveBeenCalledWith("a1");
  });

  it("orders the buttons All Albums, Customize, Calendar, Settings gear", () => {
    const { onSettings, onCalendar, container } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Calendar" }));
    expect(onCalendar).toHaveBeenCalled();
    const gear = screen.getByRole("button", { name: "Settings" });
    expect(
      [...container.querySelectorAll(".col-buttons > button")].map(
        (b) => b.textContent || b.getAttribute("aria-label"),
      ),
    ).toEqual(["All Albums", "Customize", "Calendar", "Settings"]);
    fireEvent.click(gear);
    expect(onSettings).toHaveBeenCalled();
  });

  it("goes to All Albums", () => {
    const { onAllAlbums } = setup();
    fireEvent.click(screen.getByRole("button", { name: /All Albums/ }));
    expect(onAllAlbums).toHaveBeenCalled();
  });

  it("fills an empty GOAT spot from Customize → Favorites, then moves on to the next empty spot", () => {
    const { onRushmore } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Choose favorite 2" }));
    const sheet = screen.getByRole("dialog", { name: "Customize" });
    expect(within(sheet).queryByRole("heading", { name: "Customize" })).toBeNull(); // no title text
    expect(within(sheet).queryByText(/Tap a spot/)).toBeNull();
    expect(within(sheet).getByRole("tab", { name: "Favorites" })).toHaveAttribute("aria-selected", "true");
    expect(within(sheet).getByRole("button", { name: "GOAT 2: empty" })).toHaveAttribute("aria-pressed", "true");
    expect(within(sheet).queryByText("Tragic Kingdom")).not.toBeInTheDocument(); // seen but not rated
    fireEvent.click(within(sheet).getByText("Tattoo You", { selector: ".goat-grid .pick-title" }));
    expect(onRushmore).toHaveBeenCalledWith([null, "a1", null, null]);
    expect(screen.getByRole("dialog", { name: "Customize" })).toBeInTheDocument(); // stays open
  });

  it("Favorites tab: four spots, a divider, then every rated album", () => {
    const { container, onRushmore } = setup({ ...STATE, rushmore: ["a1", null, null, null] });
    expect(screen.queryByRole("button", { name: "Edit GOATs" })).toBeNull(); // no pencil
    fireEvent.click(screen.getByRole("button", { name: "Customize" }));
    fireEvent.click(screen.getByRole("tab", { name: "Favorites" }));
    const sheet = screen.getByRole("dialog", { name: "Customize" });
    expect(container.querySelectorAll(".goat-row .goat-slot")).toHaveLength(4);
    expect(container.querySelector(".goat-row + .sheet-divider + .goat-grid")).not.toBeNull();
    expect(container.querySelectorAll(".goat-grid .pick")).toHaveLength(2); // the two rated albums
    // starts on the first empty spot; choosing another spot then an album puts it there
    expect(within(sheet).getByRole("button", { name: "GOAT 2: empty" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(sheet).getByRole("button", { name: "GOAT 1: Tattoo You" }));
    fireEvent.click(within(sheet).getByText("Loose", { selector: ".goat-grid .pick-title" }));
    expect(onRushmore).toHaveBeenCalledWith(["a2", null, null, null]);
    // GOATs are starred in the album list, not numbered
    expect(within(sheet).getByLabelText("In your GOATs")).toHaveTextContent("★");
    expect(within(sheet).queryByText(/#\d/)).toBeNull();
  });

  it("removes a GOAT from the menu", () => {
    const { onRushmore } = setup({ ...STATE, rushmore: ["a1", null, null, null] });
    fireEvent.click(screen.getByRole("button", { name: "Customize" }));
    fireEvent.click(screen.getByRole("tab", { name: "Favorites" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Tattoo You from GOATs" }));
    expect(onRushmore).toHaveBeenCalledWith([null, null, null, null]);
  });

  it("opens a GOAT's album page when its cover is tapped", () => {
    const { onOpen } = setup({ ...STATE, rushmore: ["a1", null, null, null] });
    fireEvent.click(screen.getByRole("button", { name: "Favorite 1: Tattoo You" }));
    expect(onOpen).toHaveBeenCalledWith("a1");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has no Your Albums or Your GOATs heading, and shows titles on one line like Today", () => {
    const { container } = setup();
    expect(screen.queryByRole("heading", { name: "Your GOATs" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Your Albums" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Shuffle" })).toBeNull();
    const title = container.querySelector(".col-caption .col-album")!;
    expect(title).toHaveClass("one-line");
    expect(title).toHaveAttribute("title", title.textContent!);
    expect(container.querySelector(".col-caption .col-meta")).toHaveClass("one-line");
  });

  it("changes the backdrop from Customize → Backdrop, left of All Albums", () => {
    const { container, onBackdrop } = setup();
    expect(container.querySelector(".hero-panels .rushmore")).toHaveClass("rushmore-sunset"); // default
    expect(container.querySelector(".collection")).toHaveClass("theme-sunset"); // menus and buttons follow it
    expect(screen.queryByRole("button", { name: "Change backdrop" })).toBeNull(); // no pencil on the graph
    const customize = screen.getByRole("button", { name: "Customize" });
    expect(customize.previousElementSibling).toBe(screen.getByRole("button", { name: /All Albums/ }));
    expect(screen.getByRole("button", { name: /All Albums/ })).toHaveTextContent(/^All Albums$/); // no chevron
    fireEvent.click(customize);
    const sheet = screen.getByRole("dialog", { name: "Customize" });
    expect(within(sheet).getByRole("tab", { name: "Backdrop" })).toHaveAttribute("aria-selected", "true");
    expect(within(sheet).getByRole("button", { name: /Sunset Peaks/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(sheet).getByRole("button", { name: /Retro Wave/ }));
    expect(onBackdrop).toHaveBeenCalledWith("retro");
    expect(screen.getByRole("dialog", { name: "Customize" })).toBeInTheDocument(); // stays open
    expect(screen.queryByText(/Customize the Mount Rushmore/)).toBeNull(); // no subtitle
  });

  it("shows an empty state until an album is rated", () => {
    setup({ version: 2, days: { "2026-12-04": { albumId: "a1" } } });
    expect(screen.getByText(/Albums you rate on the Today screen collect here/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Shuffle" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sort" })).not.toBeInTheDocument();
  });

  it("has a second hero panel with the temperature curve, and dots to switch", () => {
    setup();
    expect(screen.getByRole("region", { name: "Your temperatures" })).toHaveTextContent("Avg Temp:");
    const dots = screen.getAllByRole("tab");
    expect(dots.map((d) => d.getAttribute("aria-label"))).toEqual(["Mount Rushmore", "Temperatures"]);
    expect(dots[0]).toHaveAttribute("aria-selected", "true");
  });
});

describe("Collection, movies", () => {
  const MOVIES = [
    { id: "m1", title: "Jaws", year: 1975, poster: "jaws.jpg" },
    { id: "m2", title: "Alien", year: 1979, poster: null },
    { id: "m3", title: "Heat", year: 1995, poster: "heat.jpg" },
  ];
  const MSTATE: AppState = {
    ...STATE,
    backdrop: "night",
    movieRatings: { m1: { heat: 90, date: "2026-12-03" }, m2: { heat: 40, date: "2026-12-04" } },
  };
  function setupMovies(state: AppState = MSTATE) {
    const props = {
      onOpen: vi.fn(),
      onOpenMovie: vi.fn(),
      onRushmore: vi.fn(),
      onMovieRushmore: vi.fn(),
      onBackdrop: vi.fn(),
      onAllAlbums: vi.fn(),
      onSettings: vi.fn(),
    };
    const r = render(
      <Collection state={state} byId={byId} todayDate="2026-12-04" media="movies" movies={MOVIES} {...props} />,
    );
    return { ...r, ...props };
  }

  it("shows two poster spots on the same backdrop, without the mountains", () => {
    const { container } = setupMovies();
    expect(container.querySelector(".collection")).toHaveClass("theme-night");
    expect(container.querySelector(".rushmore-posters")).not.toBeNull();
    expect(container.querySelectorAll(".hero-panels .rm-slot")).toHaveLength(2);
    expect(container.querySelector(".rm-peak")).toBeNull();
  });

  it("shows All Movies in place of All Albums (off without a handler)", () => {
    setupMovies();
    expect(screen.getByRole("button", { name: "All Movies" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "All Albums" })).toBeNull();
  });

  it("lists rated movies (newest first) in a poster cover flow with year and heat", () => {
    const { container } = setupMovies();
    const flow = container.querySelector(".coverflow") as HTMLElement;
    expect(flow).toHaveClass("cf-posters");
    expect(
      within(flow)
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Alien", "Jaws"]);
    expect(container.querySelector(".col-meta")?.textContent).toMatch(/^19(75|79)$/);
    expect(container.querySelector(".col-caption .heat-chip, .col-caption [class*='heat']")).not.toBeNull();
  });

  it("fills a movie GOAT spot from Customize and saves it to the movie picks", () => {
    const { onMovieRushmore, onRushmore } = setupMovies({ ...MSTATE, movieRushmore: ["m1", null] });
    fireEvent.click(screen.getByRole("button", { name: "Choose favorite movie 2" }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getAllByRole("button", { name: /GOAT \d/ })).toHaveLength(2);
    fireEvent.click(within(sheet).getByRole("button", { name: /^Alien/ }));
    expect(onMovieRushmore).toHaveBeenCalledWith(["m1", "m2"]);
    expect(onRushmore).not.toHaveBeenCalled();
  });

  it("opens a placed movie and hides All Albums", () => {
    const { onOpenMovie } = setupMovies({ ...MSTATE, movieRushmore: [null, "m1"] });
    fireEvent.click(screen.getByRole("button", { name: "Favorite movie 2: Jaws" }));
    expect(onOpenMovie).toHaveBeenCalledWith("m1");
    expect(screen.queryByRole("button", { name: "All Albums" })).toBeNull();
  });

  it("says where rated movies will show when there are none", () => {
    setupMovies({ ...STATE });
    expect(screen.getByText("Movies you rate collect here.")).toBeInTheDocument();
  });
});
