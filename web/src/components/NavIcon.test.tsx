import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NavIcon } from "./NavIcon";

describe("NavIcon", () => {
  it("draws a different decorative icon for each kind", () => {
    const shapes = (["today", "profile", "settings", "music", "movie"] as const).map((k) => {
      const { container } = render(<NavIcon kind={k} />);
      const svg = container.querySelector("svg")!;
      expect(svg).toHaveAttribute("aria-hidden", "true");
      return svg.innerHTML;
    });
    expect(new Set(shapes).size).toBe(5);
  });
});
