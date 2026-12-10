import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ALBUMS } from "../test/fixtures";
import { Catalog } from "./Catalog";

const titles = (c: HTMLElement) => [...c.querySelectorAll(".catalog-title")].map((e) => e.textContent);

describe("Catalog", () => {
  it("lists the whole catalogue by model rank", () => {
    const { container } = render(<Catalog albums={ALBUMS} onOpen={() => {}} />);
    expect(titles(container)).toEqual(["Loose", "Tragic Kingdom", "Tattoo You"]);
    expect(screen.queryByText(/discovered/)).toBeNull(); // no count line
    expect(screen.queryByText("Discovered")).toBeNull(); // rows show only the rank
    expect(container.querySelector(".heat-chip")).toBeNull();
    expect(container.querySelector(".catalog-side")).toHaveTextContent(/^#10$/);
  });

  it("keeps the search row outside the scrolling list", () => {
    const { container } = render(<Catalog albums={ALBUMS} onOpen={() => {}} />);
    const scroll = container.querySelector(".catalog-scroll")!;
    expect(scroll.querySelector(".catalog-list")).not.toBeNull();
    expect(scroll.contains(screen.getByRole("searchbox"))).toBe(false);
  });

  it("opens an album's page", () => {
    const onOpen = vi.fn();
    render(<Catalog albums={ALBUMS} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /Tragic Kingdom/ }));
    expect(onOpen).toHaveBeenCalledWith("a3");
  });

  it("searches and sorts", () => {
    const { container } = render(<Catalog albums={ALBUMS} onOpen={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search albums" }), { target: { value: "doubt" } });
    expect(titles(container)).toEqual(["Tragic Kingdom"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(screen.queryByRole("button", { name: "Year" })).toBeNull(); // sorts live in a menu
    fireEvent.click(screen.getByRole("button", { name: "Sort: Rank" }));
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    expect(titles(container)).toEqual(["Tattoo You", "Tragic Kingdom", "Loose"]);
    expect(screen.queryByRole("dialog")).toBeNull(); // menu closes after picking
    expect(screen.getByRole("button", { name: "Sort: Year" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.getByText(/No albums match/)).toBeInTheDocument();
  });

  it("offers to suggest a album at the end of the list, with the search text", () => {
    const onSuggest = vi.fn();
    const { container } = render(<Catalog albums={ALBUMS} onOpen={() => {}} onSuggest={onSuggest} />);
    const btn = screen.getByRole("button", { name: /Can't find your album\? Suggest one/ });
    expect(container.querySelector(".catalog-scroll")!.lastElementChild).toBe(btn);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    fireEvent.click(screen.getByRole("button", { name: /Suggest one/ }));
    expect(onSuggest).toHaveBeenCalledWith("zzz");
  });

  it("lists listeners' pages after the ranked albums", () => {
    const extra = [{ ...ALBUMS[0], id: "c1", title: "Obscure Gem", rank: 0, community: true }];
    const onOpen = vi.fn();
    render(<Catalog albums={ALBUMS} community={extra} onOpen={onOpen} />);
    expect(screen.getByRole("heading", { name: "Suggested by listeners" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Obscure Gem/ }));
    expect(onOpen).toHaveBeenCalledWith("c1");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.queryByRole("heading", { name: "Suggested by listeners" })).toBeNull();
  });
});
