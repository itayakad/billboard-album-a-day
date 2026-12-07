import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS, album } from "../test/fixtures";
import { SnippetGame } from "./SnippetGame";
import type { GameState } from "../types";

const answer = album({ preview: { source: "itunes", track: "Start Me Up", url: "https://clip" } });
const byId = new Map(ALBUMS.map((a) => [a.id, a]));

function setup(game: GameState = { guesses: [] }) {
  const onGuess = vi.fn();
  const onGiveUp = vi.fn();
  render(<SnippetGame album={answer} albums={ALBUMS} byId={byId} game={game} onGuess={onGuess} onGiveUp={onGiveUp} />);
  return { onGuess, onGiveUp };
}

describe("SnippetGame", () => {
  it("doesn't show the answer, and offers the 1s clip first", () => {
    setup();
    expect(screen.queryByText("Tattoo You")).toBeNull();
    expect(screen.getByRole("button", { name: "Play 1 second clip" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip (+1s)" })).toBeInTheDocument();
  });

  it("names a past day in the title", () => {
    render(
      <SnippetGame
        album={answer}
        albums={ALBUMS}
        byId={byId}
        game={{ guesses: [] }}
        onGuess={vi.fn()}
        onGiveUp={vi.fn()}
        day="Dec 2nd"
      />,
    );
    expect(screen.getByText("Name Dec 2nd's album")).toBeInTheDocument();
  });

  it("searches the catalogue and guesses the picked album", () => {
    const { onGuess } = setup();
    fireEvent.change(screen.getByLabelText("Guess the album"), { target: { value: "nelly" } });
    fireEvent.click(screen.getByRole("option", { name: /Loose/ }));
    expect(onGuess).toHaveBeenCalledWith("a2");
  });

  it("guesses the top hit on Enter", () => {
    const { onGuess } = setup();
    const input = screen.getByLabelText("Guess the album");
    fireEvent.change(input, { target: { value: "tragic" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onGuess).toHaveBeenCalledWith("a3");
  });

  it("lists past guesses, hides them from the search, and skips or gives up", () => {
    const { onGuess, onGiveUp } = setup({ guesses: ["a2", null] });
    expect(screen.getByText("✗ Loose — Nelly Furtado")).toBeInTheDocument();
    expect(screen.getByText("Skipped")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play 4 second clip" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Guess the album"), { target: { value: "loose" } });
    expect(screen.queryByRole("option")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip (+3s)" }));
    expect(onGuess).toHaveBeenCalledWith(null);
    fireEvent.click(screen.getByRole("button", { name: "Just show me the album" }));
    expect(onGiveUp).toHaveBeenCalled();
  });

  it("plays the clip", async () => {
    const play = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      "Audio",
      vi.fn(function (this: Record<string, unknown>, src: string) {
        Object.assign(this, { src, currentTime: 0, ended: false, play, pause: vi.fn() });
      }),
    );
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Play 1 second clip" }));
    expect(await screen.findByRole("button", { name: "Stop clip" })).toBeInTheDocument();
    expect(play).toHaveBeenCalled();
  });

  it("starts the whole clip on the guess that ends the game", async () => {
    const { resetAudio, currentAudio } = await import("../lib/player");
    resetAudio();
    const { onGuess } = setup({ guesses: [] });
    fireEvent.change(screen.getByLabelText("Guess the album"), { target: { value: "tattoo" } });
    fireEvent.click(screen.getByRole("option", { name: /Tattoo You/ }));
    expect(onGuess).toHaveBeenCalledWith(answer.id);
    expect(currentAudio()?.src).toMatch(/^https:\/\/clip\/?$/);
    resetAudio();
  });
});
