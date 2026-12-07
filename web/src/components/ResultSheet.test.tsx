import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { album } from "../test/fixtures";
import { ResultSheet } from "./ResultSheet";
import { audioFor, resetAudio } from "../lib/player";

const a = album({ id: "a1", preview: { source: "itunes", track: "Start Me Up", url: "https://clip" } });

describe("ResultSheet", () => {
  afterEach(() => resetAudio());

  it("shows the score, the album and share", async () => {
    const onShare = vi.fn().mockResolvedValue("copied");
    render(
      <ResultSheet
        album={a}
        game={{ guesses: ["x", null, "a1"], result: "won" }}
        onShare={onShare}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Got it in 3!" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tattoo You" })).toBeInTheDocument();
    expect(screen.getByText("♪ Start Me Up")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Share your result" }));
    expect(await screen.findByRole("button", { name: "Copied!" })).toBeInTheDocument();
  });

  it("says when the tries ran out, and a first-try win", () => {
    const { rerender } = render(
      <ResultSheet
        album={a}
        game={{ guesses: Array(6).fill(null), result: "lost" }}
        onShare={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Out of tries" })).toBeInTheDocument();
    rerender(<ResultSheet album={a} game={{ guesses: ["a1"], result: "won" }} onShare={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Got it in 1! 🎯" })).toBeInTheDocument();
  });

  it("stops the clip when closed", () => {
    const el = audioFor("https://clip");
    const pause = vi.spyOn(el, "pause").mockImplementation(() => {});
    const onClose = vi.fn();
    render(<ResultSheet album={a} game={{ guesses: ["a1"], result: "won" }} onShare={vi.fn()} onClose={onClose} />);
    fireEvent.click(document.querySelector(".sheet-scrim")!);
    expect(pause).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
