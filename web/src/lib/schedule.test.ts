import { afterEach, describe, expect, it, vi } from "vitest";
import { ALBUMS } from "../test/fixtures";
import { EPOCH, albumForDate, dailyAlbums, dateVariants, fullDate, dayNumber, daysBetween, today } from "./schedule";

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

  it("skips excluded albums in the schedule", () => {
    const list = ALBUMS.map((a) => (a.id === "a2" ? { ...a, excluded: true } : a));
    expect(dailyAlbums(list).map((a) => a.id)).toEqual(["a1", "a3"]);
    expect(albumForDate(list, EPOCH).id).toBe("a1");
    expect(albumForDate(list, "2026-12-03").id).toBe("a3"); // a2 skipped, later days shift
    expect(albumForDate(list, "2026-12-04").id).toBe("a1"); // cycle is 2 long
  });

  it("falls back to every album if all are excluded", () => {
    const list = ALBUMS.map((a) => ({ ...a, excluded: true }));
    expect(albumForDate(list, EPOCH).id).toBe("a1");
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

  it("formats full dates with ordinals", () => {
    expect(fullDate("2026-12-02")).toBe("Wednesday, December 2nd");
    expect(fullDate("2026-12-01")).toBe("Tuesday, December 1st");
    expect(fullDate("2026-12-04")).toBe("Friday, December 4th");
    expect(fullDate("2026-12-11")).toBe("Friday, December 11th");
    expect(fullDate("2026-12-22")).toBe("Tuesday, December 22nd");
  });

  it("offers shorter date variants for tight spaces", () => {
    expect(dateVariants("2027-09-29")).toEqual(["Wednesday, September 29th", "Wednesday, Sept 29th", "Wed, Sept 29th"]);
    expect(dateVariants("2026-12-04")[2]).toBe("Fri, Dec 4th");
    expect(dateVariants("2027-05-13")[1]).toBe("Thursday, May 13th");
  });
});
