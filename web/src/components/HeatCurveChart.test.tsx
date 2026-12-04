import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UnitContext } from "../lib/units";
import { HeatCurveChart } from "./HeatCurveChart";

describe("HeatCurveChart", () => {
  it("summarizes the ratings and draws the curve and average", () => {
    const { container } = render(<HeatCurveChart heats={[60, 65, 70, 90]} />);
    expect(screen.getByText("Your Temperatures")).toBeInTheDocument();
    expect(screen.getByText("4 rated · avg 86°F")).toBeInTheDocument();
    expect(container.querySelectorAll("path")).toHaveLength(2); // area + line
    expect(container.querySelector(".hc-avg")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAccessibleName(/4 ratings by temperature, averaging 86°F/);
  });

  it("uses the chosen unit for axis labels and the readout", () => {
    render(
      <UnitContext.Provider value="C">
        <HeatCurveChart heats={[50, 50]} />
      </UnitContext.Provider>,
    );
    expect(screen.getByText("2 rated · avg 20°C")).toBeInTheDocument();
    expect(screen.getByText("40°")).toBeInTheDocument();
  });

  it("shows a readout for the touched temperature", () => {
    render(<HeatCurveChart heats={[50, 52, 55]} />);
    const svg = screen.getByRole("img");
    svg.getBoundingClientRect = () => ({ left: 0, width: 400, top: 0, height: 240 }) as DOMRect;
    fireEvent.pointerDown(svg, { clientX: 34 + 3.52 * 52 }); // heat 52
    expect(screen.getByText(/albums around 67°F/)).toBeInTheDocument();
  });

  it("asks for more ratings when there are fewer than two", () => {
    const { container } = render(<HeatCurveChart heats={[]} />);
    expect(screen.getByText("Rate a few albums to see your curve")).toBeInTheDocument();
    expect(container.querySelector(".hc-avg")).toBeNull();
  });
});
