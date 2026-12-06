import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { A1_EXTRAS, album } from "../test/fixtures";
import { InfoPanels } from "./InfoPanels";

const statOrder = (c: HTMLElement) => [...c.querySelectorAll(".stats dt")].map((d) => d.textContent);

describe("InfoPanels", () => {
  it("shows the six stats in order", () => {
    const { container } = render(<InfoPanels album={album(A1_EXTRAS)} />);
    expect(statOrder(container)).toEqual([
      "Model Rank",
      "Peak",
      "Tracks",
      "Time on Chart",
      "Genre",
      "Most Popular Song",
    ]);
    expect(container.querySelector(".stat-genre dd")).toHaveTextContent("Rock");
    expect(screen.getByText("Start Me Up")).toBeInTheDocument();
    expect(screen.getByText("40 yrs, 2 mo")).toBeInTheDocument();
    expect(screen.getByText("11")).toBeInTheDocument();
    expect(screen.getByText("#546")).toBeInTheDocument();
  });

  it("shows dashes when data is missing for an album", () => {
    const { container } = render(<InfoPanels album={album({ genre: null })} />);
    expect(screen.getAllByText("–")).toHaveLength(4); // tracks, time on chart, genre, song
    const song = container.querySelector(".stat-song dd")!;
    expect(song).toHaveTextContent("–");
    expect(container.querySelector(".stat-genre dd")).toHaveTextContent("–");
  });

  it("has no blurb panel or dots without a blurb", () => {
    const { container } = render(<InfoPanels album={album()} />);
    expect(container.querySelector(".blurb-panel")).toBeNull();
  });

  it("shows the blurb with a Learn More link to the source", () => {
    render(
      <InfoPanels album={album({ blurb: "A paragraph.", blurbSource: "https://en.wikipedia.org/wiki/Tattoo_You" })} />,
    );
    const panel = screen.getByLabelText("About this album");
    expect(within(panel).getByText("A paragraph.")).toBeInTheDocument();
    const link = within(panel).getByRole("link", { name: "Learn More" });
    expect(link).toHaveAttribute("href", "https://en.wikipedia.org/wiki/Tattoo_You");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("omits Learn More when the blurb has no source", () => {
    render(<InfoPanels album={album({ blurb: "A paragraph.", blurbSource: null })} />);
    expect(screen.queryByRole("link", { name: "Learn More" })).toBeNull();
  });

  it("shows only the stats panel for an album without a blurb, and both panels with one", () => {
    const { rerender } = render(<InfoPanels album={album()} />);
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    rerender(<InfoPanels album={album({ blurb: "Real blurb." })} />);
    expect(screen.getByText("Real blurb.")).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
  });
});
