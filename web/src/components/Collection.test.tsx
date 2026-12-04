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
  };
  const r = render(<Collection state={state} byId={byId} todayDate="2026-12-04" {...props} />);
  return { ...r, ...props };
}

describe("Collection", () => {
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
    expect(screen.getByRole("heading", { name: "Your Albums" })).toBeInTheDocument();
    expect(container.querySelector(".col-album")).toHaveTextContent("Tattoo You"); // starts in the middle
    expect(container.querySelector(".col-caption .heat-chip")).toBeInTheDocument();
  });

  it("opens the album when the center cover is tapped", () => {
    const { container, onOpen } = setup();
    fireEvent.click(container.querySelectorAll(".cf-card")[1]); // the middle one is centered
    expect(onOpen).toHaveBeenCalledWith("a1");
  });

  it("goes to All Albums", () => {
    const { onAllAlbums } = setup();
    fireEvent.click(screen.getByRole("button", { name: /All Albums/ }));
    expect(onAllAlbums).toHaveBeenCalled();
  });

  it("fills a Mount Rushmore slot from rated albums", () => {
    const { onRushmore } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Choose favorite 2" }));
    const sheet = screen.getByRole("dialog", { name: "Favorite #2" });
    expect(within(sheet).queryByText("Tragic Kingdom")).not.toBeInTheDocument(); // seen but not rated
    fireEvent.click(within(sheet).getByText("Tattoo You", { selector: ".pick-title" }));
    expect(onRushmore).toHaveBeenCalledWith([null, "a1", null, null]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("removes an album from a filled slot", () => {
    const { onRushmore } = setup({ ...STATE, rushmore: ["a1", null, null, null] });
    fireEvent.click(screen.getByRole("button", { name: "Favorite 1: Tattoo You" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove from Mount Rushmore" }));
    expect(onRushmore).toHaveBeenCalledWith([null, null, null, null]);
  });

  it("titles the Mount Rushmore", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Your GOATs" })).toBeInTheDocument();
  });

  it("changes the backdrop from the pencil beside the headings", () => {
    const { container, onBackdrop } = setup();
    expect(container.querySelector(".hero-panels .rushmore")).toHaveClass("rushmore-sunset"); // default
    const pencils = screen.getAllByRole("button", { name: "Change backdrop" });
    expect(pencils).toHaveLength(2); // one per hero panel, swiping with its heading
    pencils.forEach((p) => expect(p.closest(".hero-panel")).not.toBeNull());
    fireEvent.click(pencils[1]);
    const sheet = screen.getByRole("dialog", { name: "Choose a Backdrop" });
    expect(within(sheet).getByRole("button", { name: /Sunset Peaks/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(sheet).getByRole("button", { name: /Retro Wave/ }));
    expect(onBackdrop).toHaveBeenCalledWith("retro");
    expect(screen.queryByRole("dialog", { name: "Choose a Backdrop" })).toBeNull();
  });

  it("shows an empty state until an album is rated", () => {
    setup({ version: 2, days: { "2026-12-04": { albumId: "a1" } } });
    expect(screen.getByText(/Albums you rate on the Today screen collect here/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Shuffle" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sort" })).not.toBeInTheDocument();
  });

  it("has a second hero panel with the temperature curve, and dots to switch", () => {
    setup();
    expect(screen.getByRole("region", { name: "Your temperatures" })).toHaveTextContent("Average Rating:");
    const dots = screen.getAllByRole("tab");
    expect(dots.map((d) => d.getAttribute("aria-label"))).toEqual(["Mount Rushmore", "Temperatures"]);
    expect(dots[0]).toHaveAttribute("aria-selected", "true");
  });
});
