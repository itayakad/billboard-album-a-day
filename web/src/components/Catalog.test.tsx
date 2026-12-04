import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
      <Catalog albums={ALBUMS} state={state} byId={byId} todayDate="2026-12-03" provider="apple" />,
    );
    expect(titles(container)).toEqual(["Loose", "Tragic Kingdom", "Tattoo You"]);
    expect(screen.getByText("3 albums · 2 discovered")).toBeInTheDocument();
    expect(screen.getByText("Discovered")).toBeInTheDocument(); // Loose: discovered, not rated
    expect(container.querySelectorAll(".catalog-row")[0]).toHaveAttribute("href", "https://music.apple.com/x");
  });

  it("searches and sorts", () => {
    const { container } = render(
      <Catalog albums={ALBUMS} state={state} byId={byId} todayDate="2026-12-03" provider="spotify" />,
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
