import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS } from "../test/fixtures";
import { History } from "./History";

const byId = new Map(ALBUMS.map((a) => [a.id, a]));

describe("History", () => {
  it("lists past days newest first and opens one on click", () => {
    const onOpen = vi.fn();
    const state = {
      version: 2 as const,
      days: {
        "2026-12-02": { albumId: "a1", heat: 90 },
        "2026-12-03": { albumId: "a2" },
        "2026-12-10": { albumId: "a3" }, // future: hidden
      },
    };
    const { container } = render(<History state={state} byId={byId} todayDate="2026-12-03" onOpen={onOpen} />);
    const titles = [...container.querySelectorAll(".tile-title")].map((e) => e.textContent);
    expect(titles).toEqual(["Loose", "Tattoo You"]);
    expect(screen.getByText("not rated")).toBeInTheDocument();
    fireEvent.click(container.querySelectorAll(".tile")[1]);
    expect(onOpen).toHaveBeenCalledWith("2026-12-02");
  });

  it("shows an empty message", () => {
    render(<History state={{ version: 2, days: {} }} byId={byId} todayDate="2026-12-03" onOpen={() => {}} />);
    expect(screen.getByText(/Your past albums will show up here/)).toBeInTheDocument();
  });
});
