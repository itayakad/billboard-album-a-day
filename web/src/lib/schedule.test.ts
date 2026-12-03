import { afterEach, describe, expect, it, vi } from "vitest";
import { ALBUMS } from "../test/fixtures";
import { EPOCH, albumForDate, compactDate, dayNumber, daysBetween, today } from "./schedule";

describe("schedule", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("counts whole days across DST changes", () => {
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetween(EPOCH, EPOCH)).toBe(0);
    expect(dayNumber(EPOCH)).toBe(1);
  });

  it("cycles through the album list from the epoch, also before it", () => {
    expect(albumForDate(ALBUMS, EPOCH).id).toBe("a1");
    expect(albumForDate(ALBUMS, "2026-12-03").id).toBe("a2");
    expect(albumForDate(ALBUMS, "2026-12-05").id).toBe("a1"); // wraps
    expect(albumForDate(ALBUMS, "2026-12-01").id).toBe("a3"); // before epoch
  });

  it("uses local date, with a ?date= override", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 9, 23, 59));
    expect(today()).toBe("2027-01-09");
    window.history.replaceState(null, "", "/?date=2030-05-06");
    expect(today()).toBe("2030-05-06");
    window.history.replaceState(null, "", "/?date=bad");
    expect(today()).toBe("2027-01-09");
  });

  it("formats compact dates with ordinals", () => {
    expect(compactDate("2026-12-02")).toBe("Wed, Dec 2nd");
    expect(compactDate("2026-12-01")).toBe("Tue, Dec 1st");
    expect(compactDate("2026-12-03")).toBe("Thu, Dec 3rd");
    expect(compactDate("2026-12-11")).toBe("Fri, Dec 11th");
    expect(compactDate("2026-12-22")).toBe("Tue, Dec 22nd");
  });
});
