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

  it("orders the buttons share, clear | artist | comments, shuffle (comments disabled without a server)", () => {
    const onClear = vi.fn();
    render(
      <AlbumDetail
        album={album()}
        provider="spotify"
        entry={{ heat: 40 }}
        onRate={() => {}}
        onShuffle={() => {}}
        onClear={onClear}
        onShare={async () => "copied" as const}
      />,
    );
    const btn = screen.getByRole("button", { name: "Clear rating" });
    const order = [...document.querySelectorAll(".title-row button")].map((b) => b.getAttribute("aria-label"));
    expect(order).toEqual(["Share your result", "Clear rating", "Comments", "Shuffle to a different genre"]);
    expect(screen.getByRole("button", { name: "Comments" })).toBeDisabled();
    expect(screen.queryByRole("img", { name: /streak/ })).toBeNull();
    fireEvent.click(btn);
    expect(onClear).toHaveBeenCalled();
  });

  it("shows Clear rating and Comments without Shuffle for an album opened from a list", () => {
    const onComments = vi.fn();
    render(
      <AlbumDetail
        album={album()}
        provider="spotify"
        entry={{ heat: 40 }}
        onRate={() => {}}
        onClear={() => {}}
        onComments={onComments}
      />,
    );
    expect(screen.getByRole("button", { name: "Clear rating" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Comments" }));
    expect(onComments).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Shuffle/ })).toBeNull();
    expect(document.querySelectorAll(".title-side")).toHaveLength(2); // title stays centered
    // Clear rating on the left, Comments on the right
    const [left, right] = document.querySelectorAll(".title-side");
    expect(left).toContainElement(screen.getByRole("button", { name: "Clear rating" }));
    expect(right).toContainElement(screen.getByRole("button", { name: "Comments" }));
  });

  it("puts Restore where Shuffle was, and hides Share, once shuffled", () => {
    render(
      <AlbumDetail
        album={album()}
        provider="spotify"
        onRate={() => {}}
        onRestore={() => {}}
        onClear={() => {}}
        onShare={async () => "copied" as const}
      />,
    );
    const order = [...document.querySelectorAll(".title-row button")].map((b) => b.getAttribute("aria-label"));
    expect(order).toEqual(["Clear rating", "Comments", "Restore the album of the day"]);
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
