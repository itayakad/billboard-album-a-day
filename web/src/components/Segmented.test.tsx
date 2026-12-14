import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Segmented } from "./Segmented";

describe("Segmented", () => {
  it("marks the selected option and reports a change", () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Media"
        value="albums"
        onChange={onChange}
        options={[
          { id: "albums", label: "Albums" },
          { id: "movies", label: "Movies" },
        ]}
      />,
    );
    expect(screen.getByRole("tab", { name: "Albums" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Movies" }));
    expect(onChange).toHaveBeenCalledWith("movies");
  });
});
