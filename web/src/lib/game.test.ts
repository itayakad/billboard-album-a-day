import { describe, expect, it } from "vitest";
import { album } from "../test/fixtures";
import { MAX_TRIES, clipLength, giveUp, needsGame, newGame, play, score } from "./game";

describe("game", () => {
  it("unlocks a longer clip after each miss or skip", () => {
    let g = newGame();
    expect(clipLength(g)).toBe(1);
    g = play(g, "x", "a1");
    expect(clipLength(g)).toBe(2);
    g = play(g, null, "a1");
    expect(clipLength(g)).toBe(4);
    expect(g.result).toBeUndefined();
  });

  it("wins on the right guess and ignores later moves", () => {
    const g = play(play(newGame(), null, "a1"), "a1", "a1");
    expect(g).toEqual({ guesses: [null, "a1"], result: "won" });
    expect(play(g, "x", "a1")).toBe(g);
    expect(score(g)).toBe("2/6");
  });

  it("loses after the last try", () => {
    let g = newGame();
    for (let i = 0; i < MAX_TRIES; i++) g = play(g, "x", "a1");
    expect(g.result).toBe("lost");
    expect(score(g)).toBe("X/6");
    expect(clipLength(g)).toBe(16);
  });

  it("can be skipped entirely", () => {
    expect(giveUp(newGame()).result).toBe("skipped");
    expect(score(giveUp(newGame()))).toBe("skipped");
    expect(score(newGame())).toBeNull();
  });

  it("only hides albums that have a clip and aren't rated or finished", () => {
    const withClip = album({ preview: { source: "itunes", track: "Start Me Up", url: "https://x" } });
    expect(needsGame(album())).toBe(false);
    expect(needsGame(withClip)).toBe(true);
    expect(needsGame(withClip, { game: { guesses: ["x"] } })).toBe(true);
    expect(needsGame(withClip, { heat: 50 })).toBe(false);
    expect(needsGame(withClip, { game: { guesses: [], result: "skipped" } })).toBe(false);
  });
});

describe("play with a custom number of tries (the 5-still movie game)", () => {
  it("ends lost after the 5th miss", () => {
    let g = { guesses: [] as (string | null)[] } as import("../types").GameState;
    for (let i = 0; i < 4; i++) g = play(g, "x", "m1", 5);
    expect(g.result).toBeUndefined();
    expect(play(g, null, "m1", 5).result).toBe("lost");
  });
});
