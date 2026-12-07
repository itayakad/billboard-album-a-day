import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthScreen } from "./AuthScreen";

describe("AuthScreen", () => {
  it("offers only Google", () => {
    render(<AuthScreen onGoogle={vi.fn(async () => null)} />);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.queryByLabelText("Password")).toBeNull();
  });

  it("continues with Google", async () => {
    const onGoogle = vi.fn(async () => null);
    render(<AuthScreen onGoogle={onGoogle} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await vi.waitFor(() => expect(onGoogle).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an error if Google can't start", async () => {
    render(<AuthScreen onGoogle={async () => "Can't reach the server right now."} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the server");
  });
});
