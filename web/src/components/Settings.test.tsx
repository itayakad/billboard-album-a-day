import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Settings } from "./Settings";

const state = { version: 2 as const, provider: "spotify" as const, unit: "F" as const, days: {} };
const noop = () => {};

describe("Settings", () => {
  it("switches provider and temperature unit", () => {
    const onProvider = vi.fn(),
      onUnit = vi.fn();
    render(<Settings state={state} onProvider={onProvider} onUnit={onUnit} onImport={noop} onReset={noop} />);
    expect(screen.getByRole("button", { name: "Fahrenheit (°F)" })).toHaveClass("selected");
    fireEvent.click(screen.getByRole("button", { name: "Celsius (°C)" }));
    expect(onUnit).toHaveBeenCalledWith("C");
    fireEvent.click(screen.getByRole("button", { name: "Apple Music" }));
    expect(onProvider).toHaveBeenCalledWith("apple");
  });

  it("asks before erasing ratings", () => {
    const onReset = vi.fn();
    render(<Settings state={state} onProvider={noop} onUnit={noop} onImport={noop} onReset={onReset} />);
    fireEvent.click(screen.getByRole("button", { name: /Erase my ratings/ }));
    expect(onReset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, erase my ratings" }));
    expect(onReset).toHaveBeenCalledOnce();
  });

  it("waits for the backup before offering sign-in", () => {
    render(<Settings state={state} onProvider={noop} onUnit={noop} onImport={noop} onReset={noop} account={null} />);
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    expect(screen.getByText(/Sign-in appears once/)).toBeInTheDocument();
  });

  it("offers Google and an email link to an anonymous account", async () => {
    const onGoogle = vi.fn(async () => null);
    const onEmail = vi.fn(async (e: string) => `Check ${e} for a link to confirm.`);
    render(
      <Settings
        state={state}
        onProvider={noop}
        onUnit={noop}
        onImport={noop}
        onReset={noop}
        account={{ anonymous: true, email: null }}
        onGoogle={onGoogle}
        onEmail={onEmail}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(onGoogle).toHaveBeenCalledOnce();
    const send = screen.getByRole("button", { name: "Email me a link" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.co" } });
    await waitFor(() => expect(send).toBeEnabled());
    fireEvent.click(send);
    expect(onEmail).toHaveBeenCalledWith("a@b.co");
    expect(await screen.findByText("Check a@b.co for a link to confirm.")).toBeInTheDocument();
  });

  it("shows the signed-in email and signs out", async () => {
    const onSignOut = vi.fn(async () => {});
    render(
      <Settings
        state={state}
        onProvider={noop}
        onUnit={noop}
        onImport={noop}
        onReset={noop}
        account={{ anonymous: false, email: "a@b.co" }}
        onSignOut={onSignOut}
      />,
    );
    expect(screen.getByText(/Signed in as a@b.co/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(onSignOut).toHaveBeenCalledOnce());
  });
});
