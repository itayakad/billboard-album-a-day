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

  it("shows the album's blurb panel", () => {
    render(<AlbumDetail album={album({ blurb: "About it." })} provider="spotify" onRate={() => {}} />);
    expect(screen.getByText("About it.")).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(2); // stats + blurb panel dots
  });
});
