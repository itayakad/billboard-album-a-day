import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MOVIES, MOVIE_TITLES } from "../test/fixtures";
import { SceneGame } from "./SceneGame";

const movie = MOVIES[0];

function setup(guesses: (string | null)[] = []) {
  const onGuess = vi.fn();
  const onGiveUp = vi.fn();
  render(<SceneGame movie={movie} titles={MOVIE_TITLES} game={{ guesses }} onGuess={onGuess} onGiveUp={onGiveUp} />);
  return { onGuess, onGiveUp };
}

describe("SceneGame", () => {
  it("starts on the first still with the other four locked", () => {
    setup();
    expect(screen.getByRole("img", { name: "Scene 1 of 5" })).toHaveAttribute("src", "https://img/1.jpg");
    expect(screen.getAllByRole("tab")).toHaveLength(1);
    expect(screen.getByText("Name today's movie")).toBeInTheDocument();
  });

  it("unlocks a still per guess and lets earlier ones be viewed again", () => {
    setup([null, "m2"]);
    expect(screen.getByRole("img", { name: "Scene 3 of 5" })).toHaveAttribute("src", "https://img/3.jpg");
    expect(screen.getByText("Skipped")).toBeInTheDocument();
    expect(screen.getByText("✗ The Godfather (1972)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Scene 1" }));
    expect(screen.getByRole("img", { name: "Scene 1 of 5" })).toBeInTheDocument();
  });

  it("guesses from the title search, skips and gives up", () => {
    const { onGuess, onGiveUp } = setup(["m2"]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Guess the movie" }), { target: { value: "knight" } });
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["The Dark Knight 2008", "The Dark Knight Rises 2012"]);
    fireEvent.click(options[0]);
    expect(onGuess).toHaveBeenCalledWith("m1");
    fireEvent.click(screen.getByRole("button", { name: "Skip (next scene)" }));
    expect(onGuess).toHaveBeenLastCalledWith(null);
    fireEvent.click(screen.getByRole("button", { name: "Just show me the movie" }));
    expect(onGiveUp).toHaveBeenCalled();
  });

  it("doesn't offer a title that was already guessed", () => {
    setup(["m2"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "godfather" } });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });
});
