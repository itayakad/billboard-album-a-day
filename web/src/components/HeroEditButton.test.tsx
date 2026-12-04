import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HeroEditButton } from "./HeroEditButton";

describe("HeroEditButton", () => {
  it("is labelled and reports taps", () => {
    const onClick = vi.fn();
    render(<HeroEditButton label="Change backdrop" onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Change backdrop" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
