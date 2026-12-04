import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BACKDROPS } from "../lib/collection";
import { BackdropBack, BackdropFront } from "./Backdrop";

describe("Backdrop", () => {
  it("draws a back and front layer for every backdrop", () => {
    for (const { id } of BACKDROPS) {
      const { container, unmount } = render(
        <>
          <BackdropBack id={id} />
          <BackdropFront id={id} />
        </>,
      );
      expect(container.querySelector(".scene-back")!.childElementCount).toBeGreaterThan(0);
      expect(container.querySelector(".scene-front")!.childElementCount).toBeGreaterThan(0);
      unmount();
    }
  });

  it("splits the back layer into sky and land for every backdrop", () => {
    for (const { id } of BACKDROPS) {
      const { container, unmount } = render(
        <>
          <BackdropBack id={id} layer="sky" />
          <BackdropBack id={id} layer="land" />
        </>,
      );
      expect(container.querySelector(".layer-sky .sky-art")).not.toBeNull();
      expect(container.querySelector(".layer-land .land-art")).not.toBeNull();
      unmount();
    }
  });

  it("fits wide scenes to the height and lets the ridges run past the sides", () => {
    const { container } = render(<BackdropFront id="sunset" wide />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("preserveAspectRatio", "xMidYMax meet");
    expect(svg).toHaveAttribute("overflow", "visible");
    expect(container.querySelector("path")!.getAttribute("d")).toMatch(/^M-400 /); // ridge repeats to the left
  });
});
