import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE_URL, albumShareText, albumUrl, linkedAlbum, played, share, shareText, squares, streak } from "./share";

const won = { albumId: "a", game: { guesses: ["x", "a"], result: "won" as const } };

describe("share", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("counts a day once the game is won/lost or the album is rated", () => {
    expect(played(won)).toBe(true);
    expect(played({ albumId: "a", heat: 50 })).toBe(true);
    expect(played({ albumId: "a", game: { guesses: [], result: "skipped" } })).toBe(false);
    expect(played({ albumId: "a" })).toBe(false);
    expect(played(undefined)).toBe(false);
  });

  it("counts days in a row, from today or yesterday", () => {
    const days = { "2026-12-04": won, "2026-12-05": won, "2026-12-06": won, "2026-12-02": won };
    expect(streak(days, "2026-12-06")).toBe(3);
    expect(streak(days, "2026-12-07")).toBe(3); // today not played yet
    expect(streak(days, "2026-12-08")).toBe(0);
    expect(streak({ "2026-11-30": won, "2026-12-01": won }, "2026-12-01")).toBe(2); // across months
  });

  it("doesn't count days caught up late", () => {
    const late = { ...won, late: true };
    expect(streak({ "2026-12-05": won, "2026-12-06": late }, "2026-12-06")).toBe(1); // today late: from yesterday
    expect(streak({ "2026-12-04": won, "2026-12-05": late, "2026-12-06": won }, "2026-12-06")).toBe(1);
  });

  it("builds Wordle-style text", () => {
    const g = { guesses: ["x", null, "a"], result: "won" as const };
    expect(squares(g, "a")).toBe("🟥⬜🟩");
    expect(shareText(5, g, "a")).toBe(`Album a Day #5 🎧 3/6\n🟥⬜🟩\n${SITE_URL}`);
    const lost = { guesses: Array(6).fill("x"), result: "lost" as const };
    expect(shareText(1, lost, "a")).toBe(`Album a Day #1 🎧 X/6\n🟥🟥🟥🟥🟥🟥\n${SITE_URL}`);
  });

  it("uses the share sheet, else the clipboard", async () => {
    const s = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, share: s });
    expect(await share("hi")).toBe("shared");
    expect(s).toHaveBeenCalledWith({ text: "hi" });

    const w = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, share: undefined, clipboard: { writeText: w } });
    expect(await share("hi")).toBe("copied");
    expect(w).toHaveBeenCalledWith("hi");

    vi.stubGlobal("navigator", { share: undefined, clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) } });
    expect(await share("hi")).toBe("failed");
  });
});

describe("album links", () => {
  it("shares an unplayed album with a link to its page", () => {
    expect(albumShareText("a b")).toBe(`Check out this album!\n${SITE_URL}?album=a%20b`);
  });
  it("links today's album to the home page so it doesn't spoil the game", () => {
    expect(albumShareText("t", "t")).toBe(`Check out this album!\n${SITE_URL}`);
  });
  it("reads the album back from the link", () => {
    expect(linkedAlbum(albumUrl("a b"))).toBe("a b");
    expect(linkedAlbum(SITE_URL)).toBeNull();
  });
});
