import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Sheet, SHEET_CLOSE_MS } from "./Sheet";

describe("Sheet", () => {
  it("shows its content and closes on scrim tap or Escape", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet title="Pick" subtitle="One" onClose={onClose}>
        <p>body</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Pick" })).toHaveTextContent("body");
    fireEvent.click(container.querySelector(".sheet-scrim")!);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("puts titleExtra right after the title", () => {
    render(
      <Sheet title="Pick" titleExtra={<span>extra</span>} action={<button>act</button>} onClose={() => {}}>
        <p>body</p>
      </Sheet>,
    );
    expect(screen.getByRole("heading", { name: "Pick" }).nextElementSibling).toHaveTextContent("extra");
    expect(screen.getByRole("button", { name: "act" })).toBeInTheDocument();
  });

  /** Drag the grab area from y=300 by `dy` in 10 steps 50ms apart (a slow drag, not a flick). */
  function dragBy(dy: number) {
    const grab = document.querySelector(".sheet-grab")!;
    fireEvent.pointerDown(grab, { clientY: 300, pointerId: 1 });
    for (let i = 1; i <= 10; i++) {
      act(() => vi.advanceTimersByTime(50));
      fireEvent.pointerMove(grab, { clientY: 300 + (dy * i) / 10, pointerId: 1 });
    }
    fireEvent.pointerUp(grab, { clientY: 300 + dy, pointerId: 1 });
  }

  it("closes on a quick flick down", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <Sheet title="Pick" onClose={onClose}>
        <p>body</p>
      </Sheet>,
    );
    const grab = document.querySelector(".sheet-grab")!;
    fireEvent.pointerDown(grab, { clientY: 300, pointerId: 1 });
    act(() => vi.advanceTimersByTime(16));
    fireEvent.pointerMove(grab, { clientY: 330, pointerId: 1 });
    act(() => vi.advanceTimersByTime(16));
    fireEvent.pointerMove(grab, { clientY: 360, pointerId: 1 });
    fireEvent.pointerUp(grab, { clientY: 360, pointerId: 1 });
    expect(screen.getByTestId("sheet")).toHaveClass("closing");
    vi.useRealTimers();
  });

  it("expands when the handle is dragged up, and shrinks back when dragged down", () => {
    vi.useFakeTimers();
    render(
      <Sheet title="Pick" onClose={() => {}}>
        <p>body</p>
      </Sheet>,
    );
    dragBy(-100);
    expect(screen.getByTestId("sheet")).toHaveClass("expanded");
    dragBy(100);
    expect(screen.getByTestId("sheet")).not.toHaveClass("expanded");
    vi.useRealTimers();
  });

  it("slides out and closes when dragged down far enough", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <Sheet title="Pick" onClose={onClose}>
        <p>body</p>
      </Sheet>,
    );
    dragBy(200);
    expect(screen.getByTestId("sheet")).toHaveClass("closing");
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(SHEET_CLOSE_MS));
    expect(onClose).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("springs back from a small drag, and leaves controls in the title row tappable", () => {
    vi.useFakeTimers();
    const onAct = vi.fn();
    render(
      <Sheet title="Pick" action={<button onClick={onAct}>act</button>} onClose={() => {}}>
        <p>body</p>
      </Sheet>,
    );
    dragBy(20);
    expect(screen.getByTestId("sheet")).not.toHaveClass("expanded");
    expect(screen.getByTestId("sheet")).not.toHaveClass("closing");
    fireEvent.click(screen.getByRole("button", { name: "act" }));
    expect(onAct).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("can hide its title, keeping it as the dialog's name", () => {
    render(
      <Sheet title="Customize" hideTitle onClose={() => {}}>
        <p>body</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Customize" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Customize" })).toBeNull();
  });
});
