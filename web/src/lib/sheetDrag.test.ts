import { describe, expect, it } from "vitest";
import { DRAG_CLOSE_PX, DRAG_EXPAND_PX, settle } from "./sheetDrag";

describe("settle", () => {
  it("springs back from small drags", () => {
    expect(settle(30, 0.1, false)).toBe("stay");
    expect(settle(-20, -0.1, false)).toBe("stay");
    expect(settle(20, 0.1, true)).toBe("stay");
  });
  it("closes when dragged or flicked down", () => {
    expect(settle(DRAG_CLOSE_PX + 1, 0, false)).toBe("close");
    expect(settle(40, 0.8, false)).toBe("close");
  });
  it("expands when dragged or flicked up", () => {
    expect(settle(-DRAG_EXPAND_PX - 1, 0, false)).toBe("expand");
    expect(settle(-30, -0.8, false)).toBe("expand");
  });
  it("shrinks an expanded sheet first, closing only on a long drag", () => {
    expect(settle(DRAG_EXPAND_PX + 1, 0, true)).toBe("collapse");
    expect(settle(40, 0.8, true)).toBe("collapse");
    expect(settle(DRAG_CLOSE_PX * 3, 0, true)).toBe("close");
    expect(settle(-200, -1, true)).toBe("stay");
  });
});
