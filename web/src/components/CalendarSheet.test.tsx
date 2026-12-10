import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS, MOVIES, album } from "../test/fixtures";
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

  it("marks the Saturday and Sunday columns as weekend (movie days)", () => {
    const { container } = setup();
    const headers = [...container.querySelectorAll(".cal-wd")];
    expect(headers.map((h) => h.classList.contains("weekend"))).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    // Dec 5, 2026 is a Saturday, the 6th a Sunday; the 4th a Friday
    expect(screen.getByRole("button", { name: /^2026-12-05/ })).toHaveClass("weekend");
    expect(screen.getByRole("button", { name: "2026-12-04, missed" })).not.toHaveClass("weekend");
    expect([...container.querySelectorAll(".cal-day.off")].find((d) => d.textContent === "6")).toHaveClass("weekend");
  });
});

describe("CalendarSheet, weekend movies", () => {
  it("shows the movie's poster on weekends once played, and hides it while its game is still to play", () => {
    const movies = [{ ...MOVIES[0], poster: "https://img/poster.jpg" }];
    const base = {
      albums,
      byId: new Map(albums.map((a) => [a.id, a])),
      days: {},
      today: "2026-12-06",
      shown: "2026-12-06",
      movies,
      onCovers: () => {},
      onPick: () => {},
      onClose: () => {},
    };
    const { container, rerender } = render(
      <CalendarSheet
        {...base}
        covers={false}
        movieDays={{ "2026-12-05": { movieId: "m1", game: { guesses: ["m1"], result: "won" } } }}
      />,
    );
    const sat = screen.getByRole("button", { name: "2026-12-05, movie" });
    expect(sat.querySelector("img")).toHaveAttribute("src", "https://img/poster.jpg");
    expect(screen.getByRole("button", { name: "2026-12-06, movie, missed" }).querySelector("img")).toBeNull();
    rerender(<CalendarSheet {...base} covers movieRatings={{ m1: { heat: 80, date: "2026-12-06" } }} />);
    expect(screen.getByRole("button", { name: "2026-12-06, movie, rated" }).querySelector("img")).not.toBeNull();
    expect(container.querySelectorAll(".cal-day.movie")).toHaveLength(2);
  });
});
