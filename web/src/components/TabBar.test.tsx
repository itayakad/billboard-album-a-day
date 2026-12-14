import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TabBar } from "./TabBar";

describe("TabBar", () => {
  it("shows Today, Browse and Profile, marks the active one, and selects on tap", () => {
    const onSelect = vi.fn();
    render(<TabBar active="browse" onSelect={onSelect} />);
    const names = screen.getAllByRole("button").map((b) => b.textContent);
    expect(names).toEqual(["Today", "Browse", "Profile"]);
    expect(screen.getByRole("button", { name: "Browse" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Today" })).not.toHaveAttribute("aria-current");
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(onSelect).toHaveBeenCalledWith("profile");
  });
});
