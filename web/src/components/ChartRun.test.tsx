import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChartRun } from "./ChartRun";

describe("ChartRun", () => {
  it("draws the run with its years, dates and peak", () => {
    const { container } = render(
      <ChartRun run={{ from: "1981-09-12", to: "1983-01-08", points: [12, 1, 1, null, 150] }} />,
    );
    expect(screen.getByText("1981–1983")).toBeInTheDocument();
    expect(screen.queryByText("Peak")).toBeNull(); // the stats grid already has it
    expect(screen.getByText("Sep 1981")).toBeInTheDocument();
    expect(screen.getByText("Jan 1983")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /peaking at #1/ })).toBeInTheDocument();
    expect(container.querySelectorAll(".chart-run-area")).toHaveLength(1); // 12-1-1
    expect(container.querySelectorAll(".chart-run-dot")).toHaveLength(1); // 150 alone after the gap
    expect(container.querySelector(".chart-run-peak")).not.toBeNull();
  });

  it("shows a single year once", () => {
    render(<ChartRun run={{ from: "2020-01-04", to: "2020-03-07", points: [5, 9] }} />);
    expect(screen.getByText("2020")).toBeInTheDocument();
  });
});
