import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Movie } from "../types";
import { MovieCatalog } from "./MovieCatalog";

const M = (id: string, rank: number, title: string, year: number, director: string): Movie => ({
  id,
  rank,
  title,
  year,
  director,
  poster: `https://image.tmdb.org/t/p/w500/${id}.jpg`,
});
const MOVIES = [
  M("b", 2, "Alien", 1979, "Ridley Scott"),
  M("a", 1, "Casablanca", 1942, "Michael Curtiz"),
  M("c", 3, "Heat", 1995, "Michael Mann"),
];
const titles = (c: HTMLElement) => [...c.querySelectorAll(".catalog-title")].map((e) => e.textContent);

describe("MovieCatalog", () => {
  it("lists movies by rank with small posters", () => {
    const { container } = render(<MovieCatalog movies={MOVIES} onOpen={() => {}} />);
    expect(titles(container)).toEqual(["Casablanca", "Alien", "Heat"]);
    expect(container.querySelector("img")!.getAttribute("src")).toContain("/w92/");
    expect(container.querySelector(".catalog-side")).toHaveTextContent("#1");
  });

  it("opens a movie", () => {
    const onOpen = vi.fn();
    render(<MovieCatalog movies={MOVIES} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /Heat/ }));
    expect(onOpen).toHaveBeenCalledWith("c");
  });

  it("searches by director and sorts", () => {
    const { container } = render(<MovieCatalog movies={MOVIES} onOpen={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search movies" }), { target: { value: "michael" } });
    expect(titles(container)).toEqual(["Casablanca", "Heat"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Sort: Rank" }));
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    expect(titles(container)).toEqual(["Casablanca", "Alien", "Heat"]);
    fireEvent.click(screen.getByRole("button", { name: "Sort: Year" }));
    fireEvent.click(screen.getByRole("button", { name: "Title" }));
    expect(titles(container)).toEqual(["Alien", "Casablanca", "Heat"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.getByText(/No movies match/)).toBeInTheDocument();
  });

  it("offers to suggest a movie at the end of the list, with the search text", () => {
    const onSuggest = vi.fn();
    const { container } = render(<MovieCatalog movies={MOVIES} onOpen={() => {}} onSuggest={onSuggest} />);
    const btn = screen.getByRole("button", { name: /Can't find your movie\? Suggest one/ });
    expect(container.querySelector(".catalog-scroll")!.lastElementChild).toBe(btn);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    fireEvent.click(screen.getByRole("button", { name: /Suggest one/ }));
    expect(onSuggest).toHaveBeenCalledWith("zzz");
  });

  it("lists listeners' pages after the ranked movies", () => {
    const extra = [{ ...M("t1", 0, "Obscure Film", 2001, "Someone"), rank: undefined, community: true }];
    render(<MovieCatalog movies={MOVIES} community={extra} onOpen={() => {}} />);
    expect(screen.getByRole("heading", { name: "Suggested by listeners" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Obscure Film/ })).toBeInTheDocument();
  });
});
