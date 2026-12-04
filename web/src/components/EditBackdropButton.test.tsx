import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EditBackdropButton } from "./EditBackdropButton";

describe("EditBackdropButton", () => {
  it("is labelled and reports taps", () => {
    const onClick = vi.fn();
    render(<EditBackdropButton onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Change backdrop" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
