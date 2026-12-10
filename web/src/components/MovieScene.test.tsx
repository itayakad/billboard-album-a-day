import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MovieSceneBack, MovieSceneFront } from "./MovieScene";

describe("MovieScene (outdoor screening)", () => {
  it("is decorative and colored from the backdrop", () => {
    const a = render(<MovieSceneBack backdrop="sunset" />).container;
    const b = render(<MovieSceneBack backdrop="alpine" />).container;
    expect(a.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(a.innerHTML).not.toBe(b.innerHTML);
  });

  it("gives each backdrop its own gradient ids, so previews side by side don't share them", () => {
    const { container } = render(
      <>
        <MovieSceneBack backdrop="night" />
        <MovieSceneBack backdrop="retro" />
      </>,
    );
    const ids = [...container.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("puts the projector and the audience in front of the posters", () => {
    const { container } = render(<MovieSceneFront backdrop="night" />);
    expect(container.querySelector(".scene-front .ms-projector")).not.toBeNull();
    expect(container.querySelectorAll(".ms-audience circle")).toHaveLength(4);
  });
});
