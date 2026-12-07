import { afterEach, describe, expect, it } from "vitest";
import { audioFor, currentAudio, resetAudio } from "./player";

describe("player", () => {
  afterEach(() => resetAudio());

  it("keeps one audio element and switches its clip", () => {
    expect(currentAudio()).toBeNull();
    const a = audioFor("https://one/");
    expect(audioFor("https://one/")).toBe(a);
    expect(audioFor("https://two/")).toBe(a);
    expect(a.src).toBe("https://two/");
    expect(currentAudio()).toBe(a);
  });
});
