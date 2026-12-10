import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Settings } from "./Settings";
import type { Account } from "../lib/account";

const state = { version: 2 as const, provider: "spotify" as const, unit: "F" as const, days: {} };

function setup(over: { state?: typeof state | { version: 2; days: object }; account?: Account | null } = {}) {
  const props = {
    onProvider: vi.fn(),
    onUnit: vi.fn(),
    onOpenAccount: vi.fn(),
    onSignOut: vi.fn(async () => {}),
    onDeleteAccount: vi.fn(async () => {}),
  };
  const r = render(
    <Settings state={(over.state ?? state) as typeof state} account={over.account ?? null} {...props} />,
  );
  return { ...props, ...r };
}

describe("Settings", () => {
  it("puts each setting on one row: label left, choices right", () => {
    const { container } = setup();
    const rows = [...container.querySelectorAll(".set-row")];
    expect(rows.map((r) => r.querySelector("h3")?.textContent)).toEqual(["Music Provider", "Temperature", "Account"]);
    expect(rows[0].querySelectorAll(".set-choice")).toHaveLength(2);
    expect(rows[1].querySelectorAll(".set-choice")).toHaveLength(2);
  });

  it("switches provider (logo buttons) and temperature unit (°F / °C)", () => {
    const { onProvider, onUnit } = setup();
    expect(screen.getByRole("button", { name: "Fahrenheit" })).toHaveTextContent("°F");
    expect(screen.getByRole("button", { name: "Fahrenheit" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Celsius" }));
    expect(onUnit).toHaveBeenCalledWith("C");
    fireEvent.click(screen.getByRole("button", { name: "Apple Music" }));
    expect(onProvider).toHaveBeenCalledWith("apple");
  });

  it("shows Spotify as selected when no provider was chosen", () => {
    setup({ state: { version: 2, days: {} } });
    expect(screen.getByRole("button", { name: "Spotify" })).toHaveClass("selected");
    expect(screen.getByRole("button", { name: "Apple Music" })).not.toHaveClass("selected");
  });

  it("has no backup-file section", () => {
    setup();
    expect(screen.queryByText(/Backup/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Export" })).toBeNull();
  });

  it("waits for the backup before offering sign-in", () => {
    setup({ account: null });
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
    expect(screen.getByText("Your ratings live in this browser.")).toBeInTheDocument();
  });

  it("opens the sign-in screen from an anonymous account", () => {
    const { onOpenAccount } = setup({ account: { anonymous: true, email: null } });
    expect(screen.getByText("Not signed in")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onOpenAccount).toHaveBeenCalledOnce();
  });

  it("shows who is signed in and signs out", async () => {
    const { onSignOut } = setup({ account: { anonymous: false, email: "a@b.co" } });
    const who = screen.getByText("a@b.co"); // just the email
    expect(who.closest(".set-row")!.querySelector("h3")).toHaveTextContent("Account"); // same row
    expect(who).toHaveAttribute("title", "a@b.co");
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(onSignOut).toHaveBeenCalledOnce());
  });

  it("asks before deleting the account", async () => {
    const { onDeleteAccount } = setup({ account: { anonymous: false, email: "a@b.co" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect(onDeleteAccount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onDeleteAccount).toHaveBeenCalledOnce());
  });

  it("credits TMDB for the movie data", () => {
    setup();
    expect(screen.getByRole("link", { name: "TMDB" })).toHaveAttribute("href", "https://www.themoviedb.org/");
    expect(screen.getByText(/not endorsed or certified by TMDB/)).toBeInTheDocument();
  });
});
