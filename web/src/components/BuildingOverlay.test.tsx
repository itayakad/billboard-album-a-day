import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BuildingOverlay } from "./BuildingOverlay";

describe("BuildingOverlay", () => {
  afterEach(() => vi.useRealTimers());

  it("covers the screen with the wave and steps through what it's doing", () => {
    vi.useFakeTimers();
    render(<BuildingOverlay kind="movie" />);
    const overlay = screen.getByRole("status");
    expect(overlay.parentElement).toBe(document.body); // over everything, sheet included
    expect(overlay).toHaveTextContent("Hang tight, getting the details…");
    expect(overlay.querySelector(".building-mark .hw-wave")).not.toBeNull();
    expect(overlay).toHaveTextContent("Finding the movie");
    act(() => vi.advanceTimersByTime(7000));
    expect(overlay).toHaveTextContent("Pulling posters and stills");
    act(() => vi.advanceTimersByTime(60000));
    expect(overlay).toHaveTextContent("Writing the blurb"); // stays on the last step
  });
});
