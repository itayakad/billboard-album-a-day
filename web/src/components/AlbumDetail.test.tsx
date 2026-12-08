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

  it("has Clear rating left of Comments (disabled without a server), and clears the rating", () => {
    const onClear = vi.fn();
    render(
      <AlbumDetail
        album={album()}
        provider="spotify"
        entry={{ heat: 40 }}
        onRate={() => {}}
        onShuffle={() => {}}
        onClear={onClear}
      />,
    );
    const btn = screen.getByRole("button", { name: "Clear rating" });
    expect(btn.nextElementSibling).toBe(screen.getByRole("button", { name: "Comments" }));
    expect(screen.getByRole("button", { name: "Comments" })).toBeDisabled();
    expect(screen.queryByRole("img", { name: /streak/ })).toBeNull();
    fireEvent.click(btn);
    expect(onClear).toHaveBeenCalled();
  });

  it("disables Clear rating when there's no rating", () => {
    render(
      <AlbumDetail
        album={album()}
        provider="spotify"

        onRate={() => {}}
        onShuffle={() => {}}
        onClear={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "Clear rating" })).toBeDisabled();
  });

  it("opens comments and shows the count", () => {
    const onComments = vi.fn();
    render(
      <AlbumDetail
        album={album()}
        provider="spotify"
        onRate={() => {}}
        onShuffle={() => {}}
        onComments={onComments}
        commentCount={7}
      />,
    );
    const btn = screen.getByRole("button", { name: "Comments (7)" });
    expect(btn).toHaveTextContent("7");
    fireEvent.click(btn);
    expect(onComments).toHaveBeenCalled();
  });
});
