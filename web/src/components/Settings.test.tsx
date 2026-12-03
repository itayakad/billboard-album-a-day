import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Settings } from "./Settings";

const state = { version: 2 as const, provider: "spotify" as const, unit: "F" as const, days: {} };
const noop = () => {};

describe("Settings", () => {
  it("switches provider and temperature unit", () => {
    const onProvider = vi.fn(),
      onUnit = vi.fn();
    render(<Settings state={state} onProvider={onProvider} onUnit={onUnit} onImport={noop} onReset={noop} />);
    expect(screen.getByRole("button", { name: "Fahrenheit (°F)" })).toHaveClass("selected");
    fireEvent.click(screen.getByRole("button", { name: "Celsius (°C)" }));
    expect(onUnit).toHaveBeenCalledWith("C");
    fireEvent.click(screen.getByRole("button", { name: "Apple Music" }));
    expect(onProvider).toHaveBeenCalledWith("apple");
  });

  it("asks before erasing ratings", () => {
    const onReset = vi.fn();
    render(<Settings state={state} onProvider={noop} onUnit={noop} onImport={noop} onReset={onReset} />);
    fireEvent.click(screen.getByRole("button", { name: /Erase my ratings/ }));
    expect(onReset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, erase my ratings" }));
    expect(onReset).toHaveBeenCalledOnce();
  });
});
