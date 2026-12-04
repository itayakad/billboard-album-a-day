import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FitDate } from "./FitDate";

const visible = (c: HTMLElement) => c.querySelector(".date")!.firstChild!.textContent;

describe("FitDate", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows the full date by default", () => {
    const { container } = render(<FitDate date="2026-12-04" />);
    expect(visible(container)).toBe("Friday, December 4th");
  });

  it("picks the longest format that fits the available width", () => {
    // each variant is 10px per character wide; the date has 150px
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private cb: () => void) {}
        observe() {
          this.cb();
        }
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return { width: (this.textContent ?? "").length * 10 } as DOMRect;
    });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(150);
    const { container } = render(<FitDate date="2027-09-29" />);
    expect(visible(container)).toBe("Wed, Sept 29th"); // 140px; the other two are 200px+
    vi.unstubAllGlobals();
  });
});
