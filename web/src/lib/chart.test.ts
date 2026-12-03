import { describe, expect, it } from "vitest";
import { chartTime } from "./chart";

describe("chartTime", () => {
  it("counts the last chart week and uses the biggest units", () => {
    expect(chartTime("1981-09-12", "2021-11-13")).toBe("40 yrs, 2 mo");
    expect(chartTime("2000-01-01", "2000-12-25")).toBe("1 yr");
    expect(chartTime("2006-06-10", "2007-10-13")).toBe("1 yr, 4 mo");
  });

  it("falls back to months, then weeks", () => {
    expect(chartTime("2020-01-04", "2020-07-04")).toBe("6 mo");
    expect(chartTime("2020-01-04", "2020-01-04")).toBe("1 wk");
    expect(chartTime("2020-01-04", "2020-01-18")).toBe("3 wks");
  });
});
