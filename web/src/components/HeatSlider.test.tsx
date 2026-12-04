import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UnitContext } from "../lib/units";
import { HeatChip, HeatSlider } from "./HeatSlider";

describe("HeatSlider", () => {
  it("shows the thermometer until rated, then the tier emoji", () => {
    const { rerender, container } = render(<HeatSlider onChange={() => {}} />);
    expect(container.querySelector(".heat-thumb")).toHaveTextContent("🌡️");
    rerender(<HeatSlider value={90} onChange={() => {}} />);
    expect(container.querySelector(".heat-thumb")).toHaveTextContent("🔥");
  });

  it("shows freezing and overheated faces at the ends of the bar", () => {
    const { container } = render(<HeatSlider onChange={() => {}} />);
    expect([...container.querySelectorAll(".heat-end")].map((e) => e.textContent?.trim())).toEqual(["🥶", "🥵"]);
  });

  it("reports the new heat when dragged", () => {
    const onChange = vi.fn();
    render(<HeatSlider value={50} onChange={onChange} />);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "80" } });
    expect(onChange).toHaveBeenCalledWith(80);
  });

  it("rates on first touch even without moving", () => {
    const onChange = vi.fn();
    render(<HeatSlider onChange={onChange} />);
    fireEvent.pointerDown(screen.getByRole("slider"));
    expect(onChange).toHaveBeenCalledWith(50);
  });
});

describe("HeatChip", () => {
  it("uses the selected unit", () => {
    const { rerender } = render(
      <UnitContext.Provider value="F">
        <HeatChip heat={60} />
      </UnitContext.Provider>,
    );
    expect(screen.getByText(/75°F/)).toBeInTheDocument();
    rerender(
      <UnitContext.Provider value="C">
        <HeatChip heat={60} />
      </UnitContext.Provider>,
    );
    expect(screen.getByText(/26°C/)).toBeInTheDocument();
  });
});
