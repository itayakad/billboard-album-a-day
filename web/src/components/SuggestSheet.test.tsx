import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { routes } from "../test/fixtures";
import { SuggestSheet } from "./SuggestSheet";

// the search Edge Functions answer from routes (itunes-search: iTunes's own result shape, mapped like the function)
const fakeDb = (error: unknown = null, movies: unknown[] = []) => {
  const insert = vi.fn().mockResolvedValue({ error });
  const invoke = vi.fn(async (fn: string) => {
    if (fn !== "itunes-search") return { data: { results: movies }, error: null };
    const raw = (routes["itunes.apple.com/search"] as { results: Record<string, unknown>[] }).results;
    const results = raw.map((x) => ({
      id: String(x.collectionId),
      title: x.collectionName,
      creator: x.artistName,
      year: Number(String(x.releaseDate ?? "").slice(0, 4)) || null,
      artwork: x.artworkUrl100 ?? null,
    }));
    return { data: { results }, error: null };
  });
  return { db: { from: vi.fn(() => ({ insert })), functions: { invoke } } as unknown as SupabaseClient, insert };
};

const ITUNES = {
  results: [
    {
      collectionId: 1,
      collectionName: "Blonde",
      artistName: "Frank Ocean",
      releaseDate: "2016-08-20",
      artworkUrl100: "x",
    },
    { collectionId: 2, collectionName: "Channel Orange", artistName: "Frank Ocean", releaseDate: "2012-07-10" },
  ],
};

describe("SuggestSheet", () => {
  it("asks guests to sign in instead of showing the form", () => {
    const onSignIn = vi.fn();
    render(<SuggestSheet kind="album" signedIn={false} db={null} onSignIn={onSignIn} onClose={() => {}} />);
    expect(screen.queryByRole("searchbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onSignIn).toHaveBeenCalled();
  });

  it("searches iTunes with the list's search text, then sends the picked album", async () => {
    routes["itunes.apple.com/search"] = ITUNES;
    const { db, insert } = fakeDb();
    render(
      <SuggestSheet
        kind="album"
        initialTitle="frank"
        signedIn
        db={db}
        debounceMs={0}
        onSignIn={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole("searchbox")).toHaveValue("frank");
    fireEvent.click(await screen.findByRole("button", { name: /Channel Orange/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "Anything else?" }), { target: { value: "classic" } });
    fireEvent.click(screen.getByRole("button", { name: "Suggest" }));
    expect(await screen.findByText(/Thanks!/)).toBeInTheDocument();
    expect(insert).toHaveBeenCalledWith({
      kind: "album",
      title: "Channel Orange",
      creator: "Frank Ocean",
      note: "classic",
      source_id: "2",
      year: 2012,
      artwork: null,
    });
  });

  it("points to an album that's already in the app and opens it", async () => {
    routes["itunes.apple.com/search"] = ITUNES;
    const onOpenExisting = vi.fn();
    render(
      <SuggestSheet
        kind="album"
        initialTitle="blonde"
        signedIn
        db={fakeDb().db}
        debounceMs={0}
        items={[{ id: "a9", title: "Blonde", creator: "Frank Ocean", rank: 67 }]}
        onOpenExisting={onOpenExisting}
        onSignIn={() => {}}
        onClose={() => {}}
      />,
    );
    const row = await screen.findByRole("button", { name: /Blonde.*Already here · #67/ });
    fireEvent.click(row);
    expect(onOpenExisting).toHaveBeenCalledWith("a9");
  });

  it("searches TMDB for movies", async () => {
    const { db } = fakeDb(null, [{ id: "949", title: "Heat", year: 1995, artwork: null }]);
    render(
      <SuggestSheet
        kind="movie"
        initialTitle="heat"
        signedIn
        db={db}
        debounceMs={0}
        onSignIn={() => {}}
        onClose={() => {}}
      />,
    );
    expect(await screen.findByRole("button", { name: /Heat.*1995/ })).toBeInTheDocument();
  });

  it("lets you type it in when it isn't listed, and shows an error if sending fails", async () => {
    routes["itunes.apple.com/search"] = { results: [] };
    const { db } = fakeDb(new Error("down"));
    render(
      <SuggestSheet
        kind="album"
        initialTitle="obscure"
        signedIn
        db={db}
        debounceMs={0}
        onSignIn={() => {}}
        onClose={() => {}}
      />,
    );
    expect(await screen.findByText("No matches.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Not listed? Type it in" }));
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("obscure");
    expect(screen.getByRole("textbox", { name: "Artist" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Suggest" }));
    expect(await screen.findByText(/Couldn't send that/)).toBeInTheDocument();
  });

  it("adds a picked album: builds its page, or says why it couldn't", async () => {
    routes["itunes.apple.com/search"] = ITUNES;
    const onBuild = vi.fn().mockRejectedValueOnce({ reason: "limit" }).mockResolvedValueOnce(undefined);
    render(
      <SuggestSheet
        kind="album"
        initialTitle="frank"
        signedIn
        db={fakeDb().db}
        debounceMs={0}
        onBuild={onBuild}
        onSignIn={() => {}}
        onClose={() => {}}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Channel Orange/ }));
    expect(screen.queryByRole("button", { name: "Suggest" })).toBeNull(); // building replaces suggesting
    fireEvent.click(screen.getByRole("button", { name: "Add it" }));
    expect(screen.getByText("Hang tight, getting the details…")).toBeInTheDocument(); // while it builds
    expect(await screen.findByText(/You've added 10 today/)).toBeInTheDocument();
    expect(screen.queryByText("Hang tight, getting the details…")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add it" }));
    expect(onBuild).toHaveBeenLastCalledWith(expect.objectContaining({ id: "2", title: "Channel Orange" }));
  });
});
