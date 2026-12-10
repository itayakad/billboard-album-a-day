import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS } from "../test/fixtures";
import { CoverFlow } from "./CoverFlow";

describe("CoverFlow", () => {
  it("opens the center cover and scrolls to a side cover", () => {
    const onOpen = vi.fn();
    const { container } = render(<CoverFlow albums={ALBUMS} onIndex={() => {}} onOpen={onOpen} />);
    const flow = container.querySelector(".coverflow") as HTMLElement;
    flow.scrollTo = vi.fn();
    const cards = container.querySelectorAll(".cf-card");
    fireEvent.click(cards[0]);
    expect(onOpen).toHaveBeenCalledWith(0);
    fireEvent.click(cards[2]);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(flow.scrollTo).toHaveBeenCalled();
  });

  it("reports the centered index while scrolling", () => {
    const onIndex = vi.fn();
    const { container } = render(<CoverFlow albums={ALBUMS} onIndex={onIndex} onOpen={() => {}} />);
    const flow = container.querySelector(".coverflow") as HTMLElement;
    Object.defineProperty(flow.firstElementChild, "offsetWidth", { value: 200 });
    flow.scrollLeft = 390;
    fireEvent.scroll(flow);
    expect(onIndex).toHaveBeenLastCalledWith(2);
  });

  it("moves each card into place before tilting it, so far cards still face the center", () => {
    const { container } = render(<CoverFlow albums={ALBUMS} onIndex={() => {}} onOpen={() => {}} />);
    const t = (container.querySelectorAll(".cf-card")[2] as HTMLElement).style.transform;
    expect(t.indexOf("translateX")).toBeLessThan(t.indexOf("perspective"));
    expect(t).toMatch(/rotateY\(-\d/); // right-hand cards turn left, toward the center
  });
});

describe("CoverFlow posters", () => {
  it("marks the flow as portrait posters", () => {
    const { container } = render(<CoverFlow posters albums={ALBUMS} onIndex={() => {}} onOpen={() => {}} />);
    expect(container.querySelector(".coverflow")).toHaveClass("cf-posters");
  });
});
