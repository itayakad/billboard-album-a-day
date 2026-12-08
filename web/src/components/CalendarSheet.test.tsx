import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS, album } from "../test/fixtures";
import { CalendarSheet } from "./CalendarSheet";

const clip = { source: "itunes" as const, track: "t", url: "https://clip" };
const albums = ALBUMS.map((a) => album({ ...a, artwork: `https://art/${a.id}.jpg`, preview: clip }));

function setup(covers = false, streak?: number) {
  const onPick = vi.fn();
  const onCovers = vi.fn();
  const { container } = render(
    <CalendarSheet
      albums={albums}
      byId={new Map(albums.map((a) => [a.id, a]))}
      days={{ "2026-12-02": { albumId: "a1", heat: 90 }, "2026-12-03": { albumId: "a2" } }}
      today="2026-12-05"
      shown="2026-12-05"
      streak={streak}
      covers={covers}
      onCovers={onCovers}
      onPick={onPick}
      onClose={() => {}}
    />,
  );
  return { onPick, onCovers, container };
}

describe("CalendarSheet", () => {
  it("shows the streak right after the Calendar title", () => {
    setup(false, 4);
    const chip = screen.getByRole("img", { name: "4-day streak" });
    expect(chip.previousElementSibling).toHaveTextContent("Calendar");
  });

  it("hides covers only of days whose game is still to play, and locks the future", () => {
    const { container } = setup();
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeInTheDocument();
    // the 2nd is rated: nothing to spoil, so its cover shows
    expect(screen.getByRole("button", { name: "2026-12-02, rated" }).querySelector("img")).not.toBeNull();
    for (const name of ["2026-12-03", "2026-12-04, missed"]) {
      const b = screen.getByRole("button", { name });
      expect(b).toHaveClass("blank");
      expect(b.style.background).toBe("");
    }
    expect(screen.queryByRole("button", { name: /2026-12-06/ })).toBeNull(); // the future is locked
    expect(screen.queryByRole("button", { name: /2026-12-01/ })).toBeNull(); // before the first day
    expect(container.querySelector(".cal-day.is-today")).toHaveTextContent("5");
    expect(container.querySelectorAll(".cal-day img")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled();
  });

  it("shows covers when switched on, and reports the switch", () => {
    const { container, onCovers } = setup(true);
    expect(container.querySelectorAll(".cal-day img")).toHaveLength(4);
    fireEvent.click(screen.getByRole("switch", { name: "Show covers" }));
    expect(onCovers).toHaveBeenCalledWith(false);
  });

  it("opens a day", () => {
    const { onPick } = setup();
    fireEvent.click(screen.getByRole("button", { name: "2026-12-04, missed" }));
    expect(onPick).toHaveBeenCalledWith("2026-12-04");
  });
});
