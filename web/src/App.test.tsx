import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App";

const KEY = "albumADay.v2";

describe("App", () => {
  beforeEach(() => window.history.replaceState(null, "", "/?date=2026-12-03"));

  it("asks for a music provider on first run", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Apple Music" }));
    expect(JSON.parse(localStorage.getItem(KEY)!).provider).toBe("apple");
  });

  it("shows the day's album and records the visit", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", unit: "F", days: {} }));
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Loose" })).toBeInTheDocument();
    expect(screen.getByTitle("Thursday, December 3rd")).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!).days["2026-12-03"]).toEqual({ albumId: "a2" }));
  });

  it("saves a heat rating", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    fireEvent.change(screen.getByRole("slider"), { target: { value: "88" } });
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!).days["2026-12-03"].heat).toBe(88));
  });

  it("navigates with the top-right menu", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    const menu = screen.getByRole("button", { name: "Menu" });
    fireEvent.click(menu);
    expect(container.querySelector(".menu")).toHaveClass("open");
    fireEvent.click(screen.getByRole("menuitem", { name: /Settings/ }));
    expect(container.querySelector(".topbar .date")).toHaveTextContent("Settings");
    expect(container.querySelector(".menu")).not.toHaveClass("open");
  });

  it("tints the background with the album's colors on Today only", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, provider: "spotify", days: {} }));
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "Loose" });
    const backdrop = container.querySelector(".backdrop") as HTMLElement;
    await waitFor(() => expect(backdrop).toHaveClass("tinted"));
    expect(backdrop.style.getPropertyValue("--c1")).toMatch(/^hsl\(/);
    const strip = container.querySelector(".status-tint") as HTMLElement;
    expect(strip.style.backgroundColor).not.toBe("rgb(17, 18, 20)"); // album color on Today
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Stats/ }));
    expect(backdrop).not.toHaveClass("tinted");
    expect(strip.style.backgroundColor).toBe("rgb(17, 18, 20)"); // plain background elsewhere
  });
});
