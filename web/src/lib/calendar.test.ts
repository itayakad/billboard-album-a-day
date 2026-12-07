import { describe, expect, it } from "vitest";
import { monthDay, monthGrid, monthTitle, months, openable } from "./calendar";

describe("calendar", () => {
  it("formats the short date", () => {
    expect(monthDay("2026-12-06")).toBe("Dec 6th");
    expect(monthDay("2026-12-01")).toBe("Dec 1st");
    expect(monthDay("2027-01-02")).toBe("Jan 2nd");
    expect(monthDay("2027-01-03")).toBe("Jan 3rd");
    expect(monthDay("2027-01-11")).toBe("Jan 11th");
    expect(monthDay("2027-01-22")).toBe("Jan 22nd");
    expect(monthTitle("2026-12")).toBe("December 2026");
  });

  it("lists months from the first day to today, across years", () => {
    expect(months("2026-12-06")).toEqual(["2026-12"]);
    expect(months("2027-02-01")).toEqual(["2026-12", "2027-01", "2027-02"]);
  });

  it("lays out a month Sunday first", () => {
    const g = monthGrid("2026-12"); // Dec 1, 2026 is a Tuesday
    expect(g.slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(g.length).toBe(2 + 31);
    expect(g.at(-1)).toBe("2026-12-31");
  });

  it("opens days from the first day through today", () => {
    expect(openable("2026-12-01", "2026-12-06")).toBe(false);
    expect(openable("2026-12-02", "2026-12-06")).toBe(true);
    expect(openable("2026-12-06", "2026-12-06")).toBe(true);
    expect(openable("2026-12-07", "2026-12-06")).toBe(false);
  });
});
