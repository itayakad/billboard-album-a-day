import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UnitContext } from "../lib/units";
import { HeatCurveChart } from "./HeatCurveChart";

describe("HeatCurveChart", () => {
  it("titles the chart with the average rating and draws only the curve and temperature axis", () => {
    const { container } = render(<HeatCurveChart heats={[60, 65, 70, 90]} />);
    expect(screen.getByRole("heading", { name: "Average Rating: 86°F" })).toBeInTheDocument();
    expect(screen.queryByText("Your Temperatures")).toBeNull();
    expect(screen.queryByText(/rated/)).toBeNull();
    expect(container.querySelectorAll("path")).toHaveLength(2); // area + line
    expect(container.querySelector(".hc-area")).toHaveAttribute("opacity", "0.9"); // faint fill under the curve
    expect(container.querySelector(".hc-avg")).toBeNull(); // no average line
    expect(container.querySelectorAll(".hc-grid")).toHaveLength(1); // baseline only, no vertical axis
    expect(screen.getByRole("img")).toHaveAccessibleName(/4 ratings by temperature, averaging 86°F/);
  });

  it("uses the chosen unit for the axis and the average", () => {
    render(
      <UnitContext.Provider value="C">
        <HeatCurveChart heats={[50, 50]} />
      </UnitContext.Provider>,
    );
    expect(screen.getByText("Average Rating: 20°C")).toBeInTheDocument();
    expect(screen.getByText("40°")).toBeInTheDocument();
  });

  it("sits on the chosen backdrop's sky", () => {
    const { container } = render(<HeatCurveChart heats={[50, 60]} backdrop="night" />);
    expect(container.querySelector(".heat-curve")).toHaveClass("sky", "sky-night");
  });

  it("asks for more ratings when there are fewer than two", () => {
    render(<HeatCurveChart heats={[]} />);
    expect(screen.getByText("Rate a few albums to see your curve")).toBeInTheDocument();
    expect(screen.getByText("Average Rating: –")).toBeInTheDocument();
  });
});
