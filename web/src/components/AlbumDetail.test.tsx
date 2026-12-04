import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { album } from "../test/fixtures";
import { AlbumDetail } from "./AlbumDetail";

describe("AlbumDetail", () => {
  it("shows the heat slider when the album can be rated", () => {
    render(<AlbumDetail album={album()} provider="spotify" onRate={() => {}} />);
    expect(screen.getByRole("slider")).toBeInTheDocument();
  });

  it("shows a note instead of the slider, and a placeholder blurb panel, when it can't be rated yet", () => {
    const { container } = render(
      <AlbumDetail album={album()} provider="spotify" rateNote="Rate it later." blurbPlaceholder="Write-up coming." />,
    );
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.getByText("Rate it later.")).toBeInTheDocument();
    expect(container.querySelector(".blurb-placeholder")).toHaveTextContent("Write-up coming.");
    expect(screen.getAllByRole("tab")).toHaveLength(2); // stats + placeholder panel dots
  });
});
