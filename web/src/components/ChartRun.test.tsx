import { fireEvent, render, screen } from "@testing-library/react";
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

  it("shows the tapped week's rank and its first day", () => {
    const { container } = render(
      <ChartRun run={{ from: "1981-09-12", to: "1981-10-03", points: [12, 1, null, 9], weeks: [0, 1, null, 3] }} />,
    );
    const plot = container.querySelector(".chart-run-plot")!;
    plot.getBoundingClientRect = () => ({ left: 0, width: 300, top: 0, height: 100 }) as DOMRect;
    fireEvent.pointerUp(plot, { clientX: 100 }); // a third of the way: the 2nd point
    expect(screen.getByText("Week of Sep 13, 1981")).toBeInTheDocument();
    expect(screen.getByText("#1")).toBeInTheDocument();
    fireEvent.pointerUp(plot, { clientX: 300 });
    expect(screen.getByText("Week of Sep 27, 1981")).toBeInTheDocument();
    expect(screen.getByText("#9")).toBeInTheDocument();
  });

  it("draws a movie's weekend run to #50 and dates weekends by their Friday", () => {
    const { container } = render(
      <ChartRun run={{ from: "2019-04-26", to: "2019-05-10", points: [1, 50, 25], weeks: [0, 1, 2] }} movie />,
    );
    expect(screen.getByRole("img", { name: /Weekend box office ranks/ })).toBeInTheDocument();
    const plot = container.querySelector(".chart-run-plot")!;
    plot.getBoundingClientRect = () => ({ left: 0, width: 300, top: 0, height: 100 }) as DOMRect;
    fireEvent.pointerUp(plot, { clientX: 150 });
    expect(screen.getByText("Weekend of May 3, 2019")).toBeInTheDocument();
    const dot = container.querySelector<HTMLElement>(".chart-run-sel-dot")!;
    expect(dot.style.top).toBe("100%"); // #50 sits at the bottom
  });
});
