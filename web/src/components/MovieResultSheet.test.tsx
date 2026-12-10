import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MOVIES } from "../test/fixtures";
import { MovieResultSheet } from "./MovieResultSheet";

const movie = { ...MOVIES[0], trailer: "https://www.youtube.com/watch?v=abc" };

describe("MovieResultSheet", () => {
  it("says how many tries it took and links to the trailer", () => {
    render(
      <MovieResultSheet
        movie={movie}
        game={{ guesses: [null, "m1"], result: "won" }}
        onShare={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Got it in 2!")).toBeInTheDocument();
    expect(screen.getByText("Christopher Nolan, 2008")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "▶ Watch the trailer" })).toHaveAttribute("href", movie.trailer);
  });

  it("shows the answer when out of tries, without a trailer link if there is none", () => {
    const game = { guesses: ["a", "b", "c", "d", "e"], result: "lost" as const };
    render(<MovieResultSheet movie={MOVIES[0]} game={game} onShare={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText("Out of tries")).toBeInTheDocument();
    expect(screen.getByText("It was this one. 5/5 tries used.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shares", () => {
    const onShare = vi.fn(async () => "shared" as const);
    render(
      <MovieResultSheet movie={movie} game={{ guesses: ["m1"], result: "won" }} onShare={onShare} onClose={vi.fn()} />,
    );
    expect(screen.getByText("Got it in 1! 🎯")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Share your result" }));
    expect(onShare).toHaveBeenCalled();
  });
});
