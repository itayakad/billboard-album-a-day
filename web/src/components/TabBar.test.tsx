import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TabBar } from "./TabBar";

describe("TabBar", () => {
  it("shows Browse, Today (in the middle) and Profile as icons, marks the active one, and selects on tap", () => {
    const onSelect = vi.fn();
    render(<TabBar active="browse" onSelect={onSelect} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Browse", "Today", "Profile"]);
    expect(buttons.every((b) => b.textContent === "")).toBe(true); // no text labels
    expect(screen.getByRole("button", { name: "Browse" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Today" })).not.toHaveAttribute("aria-current");
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(onSelect).toHaveBeenCalledWith("profile");
  });
});
