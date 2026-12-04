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
});
