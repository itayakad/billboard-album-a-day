import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS } from "../test/fixtures";
import { Catalog } from "./Catalog";

const byId = new Map(ALBUMS.map((a) => [a.id, a]));
const state = {
  version: 2 as const,
  days: { "2026-12-02": { albumId: "a1", heat: 90 }, "2026-12-03": { albumId: "a2" } },
};
const titles = (c: HTMLElement) => [...c.querySelectorAll(".catalog-title")].map((e) => e.textContent);

describe("Catalog", () => {
  it("lists the whole catalogue by model rank, marking discovered albums", () => {
    const { container } = render(
      <Catalog albums={ALBUMS} state={state} byId={byId} todayDate="2026-12-03" onOpen={() => {}} />,
    );
    expect(titles(container)).toEqual(["Loose", "Tragic Kingdom", "Tattoo You"]);
    expect(screen.getByText("3 albums · 2 discovered")).toBeInTheDocument();
    expect(screen.queryByText("Discovered")).toBeNull(); // rows show only the rank
    expect(container.querySelector(".heat-chip")).toBeNull();
    expect(container.querySelector(".catalog-side")).toHaveTextContent(/^#10$/);
  });

  it("opens an album's page", () => {
    const onOpen = vi.fn();
    render(<Catalog albums={ALBUMS} state={state} byId={byId} todayDate="2026-12-03" onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /Tragic Kingdom/ }));
    expect(onOpen).toHaveBeenCalledWith("a3");
  });

  it("searches and sorts", () => {
    const { container } = render(
      <Catalog albums={ALBUMS} state={state} byId={byId} todayDate="2026-12-03" onOpen={() => {}} />,
    );
    fireEvent.change(screen.getByRole("searchbox", { name: "Search albums" }), { target: { value: "doubt" } });
    expect(titles(container)).toEqual(["Tragic Kingdom"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    expect(titles(container)).toEqual(["Tattoo You", "Tragic Kingdom", "Loose"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.getByText(/No albums match/)).toBeInTheDocument();
  });
});
