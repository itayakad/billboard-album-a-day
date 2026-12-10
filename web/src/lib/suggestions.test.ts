import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_NOTE, submitSuggestion, suggestionRow } from "./suggestions";

describe("suggestionRow", () => {
  it("trims, caps and drops empty optional fields", () => {
    expect(suggestionRow({ kind: "album", title: "  Blonde ", creator: " Frank Ocean ", note: "  " })).toMatchObject({
      kind: "album",
      title: "Blonde",
      creator: "Frank Ocean",
      note: null,
    });
    expect(suggestionRow({ kind: "movie", title: "x", note: "n".repeat(900) })!.note).toHaveLength(MAX_NOTE);
  });

  it("is null without a title", () => {
    expect(suggestionRow({ kind: "movie", title: "   " })).toBeNull();
  });
});

describe("submitSuggestion", () => {
  const fakeDb = (error: unknown = null) => {
    const insert = vi.fn().mockResolvedValue({ error });
    return { db: { from: vi.fn(() => ({ insert })) } as unknown as SupabaseClient, insert };
  };

  it("inserts the row into suggestions", async () => {
    const { db, insert } = fakeDb();
    await submitSuggestion(db, { kind: "album", title: "Blonde", creator: "Frank Ocean" });
    expect(db.from).toHaveBeenCalledWith("suggestions");
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "album", title: "Blonde", creator: "Frank Ocean", note: null, source_id: null }),
    );
  });

  it("skips an empty title and throws on a server error", async () => {
    const empty = fakeDb();
    await submitSuggestion(empty.db, { kind: "album", title: " " });
    expect(empty.insert).not.toHaveBeenCalled();
    await expect(submitSuggestion(fakeDb(new Error("no")).db, { kind: "album", title: "a" })).rejects.toThrow();
  });
});

describe("search", () => {
  it("maps iTunes albums to hits", async () => {
    const { routes } = await import("../test/fixtures");
    routes["itunes.apple.com/search"] = {
      results: [
        {
          collectionId: 1146195596,
          collectionName: "Blonde",
          artistName: "Frank Ocean",
          releaseDate: "2016-08-20T07:00:00Z",
          artworkUrl100: "https://art/100.jpg",
        },
        { wrapperType: "artist" }, // no collection: dropped
      ],
    };
    const { searchItunes } = await import("./suggestions");
    expect(await searchItunes("blonde")).toEqual([
      { id: "1146195596", title: "Blonde", creator: "Frank Ocean", year: 2016, artwork: "https://art/100.jpg" },
    ]);
    expect(await searchItunes("  ")).toEqual([]);
  });

  it("searches TMDB through the tmdb-search function", async () => {
    const invoke = vi.fn().mockResolvedValue({
      data: { results: [{ id: 949, title: "Heat", year: 1995, artwork: null }] },
      error: null,
    });
    const db = { functions: { invoke } } as unknown as SupabaseClient;
    const { searchTmdb } = await import("./suggestions");
    expect(await searchTmdb(db, "heat")).toEqual([{ id: "949", title: "Heat", year: 1995, artwork: null }]);
    expect(invoke).toHaveBeenCalledWith("tmdb-search", { body: { query: "heat" } });
  });
});

describe("alreadyHere", () => {
  it("matches albums by title and artist, ignoring editions", async () => {
    const { alreadyHere } = await import("./suggestions");
    const items = [{ id: "a1", title: "Blonde", creator: "Frank Ocean", rank: 67 }];
    const hit = (title: string, creator: string) => ({ id: "x", title, creator, year: 2016, artwork: null });
    expect(alreadyHere(hit("Blonde (Deluxe Edition)", "Frank Ocean"), items, "album")?.id).toBe("a1");
    expect(alreadyHere(hit("Blonde", "Someone Else"), items, "album")).toBeNull();
  });

  it("matches movies by title and a year within one", async () => {
    const { alreadyHere } = await import("./suggestions");
    const items = [{ id: "m1", title: "Heat", year: 1995 }];
    const hit = (year: number) => ({ id: "x", title: "Heat", year, artwork: null });
    expect(alreadyHere(hit(1996), items, "movie")?.id).toBe("m1");
    expect(alreadyHere(hit(1986), items, "movie")).toBeNull();
  });
});
