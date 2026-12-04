import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { album } from "../test/fixtures";
import { AlbumDetail } from "./AlbumDetail";

describe("AlbumDetail", () => {
  it("shows the rating and reports a new one", () => {
    const onRate = vi.fn();
    render(<AlbumDetail album={album()} provider="spotify" entry={{ heat: 40, review: "ok" }} onRate={onRate} />);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "75" } });
    expect(onRate).toHaveBeenCalledWith(75, "ok");
  });

  it("shows a placeholder blurb panel when there is no blurb", () => {
    const { container } = render(
      <AlbumDetail album={album()} provider="spotify" blurbPlaceholder="Write-up coming." onRate={() => {}} />,
    );
    expect(container.querySelector(".blurb-placeholder")).toHaveTextContent("Write-up coming.");
    expect(screen.getAllByRole("tab")).toHaveLength(2); // stats + placeholder panel dots
  });
});
