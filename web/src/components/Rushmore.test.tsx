import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS } from "../test/fixtures";
import { Rushmore } from "./Rushmore";

describe("Rushmore", () => {
  it("shows four slots on the chosen backdrop and reports taps", () => {
    const onSlot = vi.fn();
    const { container } = render(<Rushmore backdrop="night" slots={[ALBUMS[0], null]} onSlot={onSlot} />);
    expect(container.querySelector(".rushmore")).toHaveClass("rushmore-night");
    expect(container.querySelectorAll(".rm-slot")).toHaveLength(4);
    expect(container.querySelectorAll(".rm-slot.empty")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Choose favorite 3" }));
    expect(onSlot).toHaveBeenCalledWith(2);
  });

  it("is a static picture when not editable", () => {
    render(<Rushmore backdrop="alpine" slots={[]} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
  it("draws four peaks behind the covers, one per cover", () => {
    const { container } = render(<Rushmore backdrop="alpine" slots={[null, null, null, null]} />);
    const covers = container.querySelector(".rushmore-covers")!;
    expect(covers.querySelectorAll(".rm-peak")).toHaveLength(4);
    expect(covers.querySelector(".rm-peak-3")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("Rushmore peaks", () => {
  it("carry their slopes below the covers so they reach down behind the near ridge", () => {
    const { container } = render(<Rushmore backdrop="sunset" slots={[null, null, null, null]} />);
    const lit = container.querySelector(".rm-peak-0 .rm-peak-lit")!.getAttribute("d")!;
    const ys = [...lit.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2]));
    expect(Math.max(...ys)).toBeGreaterThan(100);
  });
});

describe("Rushmore posters (movies)", () => {
  it("draws two portrait spots and no peaks", () => {
    const { container } = render(<Rushmore backdrop="sunset" posters slots={[null, null]} onSlot={() => {}} />);
    expect(container.querySelector(".rushmore")).toHaveClass("rushmore-posters");
    expect(container.querySelectorAll(".rm-slot")).toHaveLength(2);
    expect(container.querySelector(".rm-peak")).toBeNull();
    expect(screen.getByRole("button", { name: "Choose favorite movie 1" })).toBeInTheDocument();
  });
});
