import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Sheet } from "./Sheet";

describe("Sheet", () => {
  it("shows its content and closes on scrim tap or Escape", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet title="Pick" subtitle="One" onClose={onClose}>
        <p>body</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Pick" })).toHaveTextContent("body");
    fireEvent.click(container.querySelector(".sheet-scrim")!);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
