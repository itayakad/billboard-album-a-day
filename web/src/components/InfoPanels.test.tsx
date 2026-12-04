import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { album } from "../test/fixtures";
import { InfoPanels } from "./InfoPanels";

const statOrder = (c: HTMLElement) => [...c.querySelectorAll(".stats dt")].map((d) => d.textContent);

describe("InfoPanels", () => {
  it("shows the six stats in order with loaded data", async () => {
    const { container } = render(<InfoPanels album={album()} />);
    expect(statOrder(container)).toEqual([
      "Model Rank",
      "Peak",
      "Tracks",
      "Time on Chart",
      "Genre",
      "Most Popular Song",
    ]);
    expect(container.querySelector(".stat-genre dd")).toHaveTextContent("Rock");
    expect(await screen.findByText("Start Me Up")).toBeInTheDocument();
    expect(screen.getByText("40 yrs, 2 mo")).toBeInTheDocument();
    expect(screen.getByText("11")).toBeInTheDocument();
    expect(screen.getByText("#546")).toBeInTheDocument();
  });

  it("shows dashes when extra data is missing for an album", async () => {
    const { container } = render(<InfoPanels album={album({ id: "unknown", genre: null })} />);
    await screen.findAllByText("–");
    const song = container.querySelector(".stat-song dd")!;
    expect(song).toHaveTextContent("–");
    expect(container.querySelector(".stat-genre dd")).toHaveTextContent("–");
  });

  it("has no blurb panel or dots without a blurb", () => {
    const { container } = render(<InfoPanels album={album()} />);
    expect(container.querySelector(".blurb-panel")).toBeNull();
  });

  it("shows the blurb with a Learn More link to the source", () => {
    render(<InfoPanels album={album()} blurb="A paragraph." source="https://en.wikipedia.org/wiki/Tattoo_You" />);
    const panel = screen.getByLabelText("About this album");
    expect(within(panel).getByText("A paragraph.")).toBeInTheDocument();
    const link = within(panel).getByRole("link", { name: "Learn More" });
    expect(link).toHaveAttribute("href", "https://en.wikipedia.org/wiki/Tattoo_You");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("omits Learn More when the blurb has no source", () => {
    render(<InfoPanels album={album()} blurb="A paragraph." />);
    expect(screen.queryByRole("link", { name: "Learn More" })).toBeNull();
  });

  it("shows a placeholder panel when there is no blurb, but the real blurb when there is", async () => {
    const { container, rerender } = render(<InfoPanels album={album()} blurbPlaceholder="Coming soon." />);
    expect(container.querySelector(".blurb-placeholder")).toHaveTextContent("Coming soon.");
    rerender(<InfoPanels album={album()} blurb="Real blurb." blurbPlaceholder="Coming soon." />);
    expect(container.querySelector(".blurb-placeholder")).not.toBeInTheDocument();
    expect(screen.getByText("Real blurb.")).toBeInTheDocument();
  });
});
