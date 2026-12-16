import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MOVIES } from "../test/fixtures";
import { MovieDetail } from "./MovieDetail";

const movie = MOVIES[0];

describe("MovieDetail", () => {
  it("shows the poster (not a link), director and year, and six stats", () => {
    const { container } = render(<MovieDetail movie={movie} onRate={() => {}} />);
    expect(screen.getByRole("img", { name: "The Dark Knight poster" })).toBeInTheDocument();
    expect(container.querySelector("a")).toBeNull();
    expect(screen.getByText("Christopher Nolan, 2008")).toBeInTheDocument();
    const stats = [...container.querySelectorAll(".stats > div")].map((d) => d.textContent);
    expect(stats).toEqual([
      "Rank#1",
      "Box Office$1.6B",
      "Awards (Oscars)4 (2)",
      "Length2 hrs 32 min",
      "GenreAction",
      "DirectorChristopher Nolan",
    ]);
  });

  it("shows dashes for missing stats and the blurb panel when there is one", () => {
    const bare = { id: "x", title: "X", year: 1990, poster: null, blurb: "A short note.", blurbSource: "https://w/X" };
    const { container } = render(<MovieDetail movie={bare} onRate={() => {}} />);
    expect(screen.getByText("A short note.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Learn More" })).toHaveAttribute("href", "https://w/X");
    expect(container.querySelectorAll(".stats dd")[2]).toHaveTextContent("–");
    expect(screen.getByText("X", { selector: ".cover span" })).toBeInTheDocument();
  });

  it("clears the rating and shares", () => {
    const onClear = vi.fn();
    const onShare = vi.fn(async () => "shared" as const);
    render(<MovieDetail movie={movie} entry={{ heat: 80 }} onRate={() => {}} onClear={onClear} onShare={onShare} />);
    fireEvent.click(screen.getByRole("button", { name: "Clear rating" }));
    fireEvent.click(screen.getByRole("button", { name: "Share your result" }));
    expect(onClear).toHaveBeenCalled();
    expect(onShare).toHaveBeenCalled();
    // comments and shuffle are there, like on the album page, but off for movies for now
    expect(screen.getByRole("button", { name: "Comments" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Shuffle to a different genre" })).toBeDisabled();
  });

  it("says Fan Pick for the rank of a listener's pick", () => {
    const { container } = render(<MovieDetail movie={{ ...movie, rank: 912, community: true }} onRate={() => {}} />);
    const rank = [...container.querySelectorAll("dt")].find((d) => d.textContent === "Rank")!.nextElementSibling;
    expect(rank).toHaveTextContent("Fan Pick");
  });

  it("adds the weekend box office chart panel when the movie has a run", () => {
    const chart = { from: "2019-04-26", to: "2019-05-10", points: [1, null, 3], weeks: [0, null, 2] };
    const { container, rerender } = render(<MovieDetail movie={movie} onRate={() => {}} />);
    expect(screen.queryByRole("region", { name: "Chart run" })).toBeNull();
    rerender(<MovieDetail movie={{ ...movie, chart }} onRate={() => {}} />);
    expect(screen.getByRole("region", { name: "Chart run" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Weekend box office ranks from 2019 to 2019/ })).toBeInTheDocument();
    expect(container.querySelectorAll(".dots button").length).toBeGreaterThanOrEqual(2);
  });

  it("shows a Chart panel with a note for movies before 1982, and none for later movies without a run", () => {
    const { rerender } = render(<MovieDetail movie={{ ...movie, year: 1972, chart: undefined }} onRate={() => {}} />);
    expect(screen.getByRole("region", { name: "Chart run" })).toHaveTextContent(/movies before then aren't featured/);
    expect(screen.getByRole("tab", { name: "Chart" })).toBeInTheDocument();
    rerender(<MovieDetail movie={{ ...movie, year: 2008, chart: undefined }} onRate={() => {}} />);
    expect(screen.queryByRole("region", { name: "Chart run" })).toBeNull();
  });
});
