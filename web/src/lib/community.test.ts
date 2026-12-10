import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BuildError, buildItem, fromRows, loadCommunity, rankLabel } from "./community";

const album = { id: "x1", title: "Obscure", performer: "Someone", rank: null, releaseYear: "1999" };
const movie = { id: "tmdb-5", title: "Heat", year: 1995 };

describe("community items", () => {
  it("marks rows as community, with rank 0 for never-ranked albums", () => {
    const c = fromRows([
      { kind: "album", data: album },
      { kind: "movie", data: movie },
      { kind: "album", data: {} }, // no id: skipped
    ]);
    expect(c.albums).toEqual([{ ...album, community: true, rank: 0 }]);
    expect(c.movies).toEqual([{ ...movie, community: true }]);
  });

  it("loads from community_items", async () => {
    const order = vi.fn().mockResolvedValue({ data: [{ kind: "album", data: album }], error: null });
    const db = { from: vi.fn(() => ({ select: () => ({ order }) })) } as unknown as SupabaseClient;
    expect((await loadCommunity(db)).albums[0].id).toBe("x1");
    expect(db.from).toHaveBeenCalledWith("community_items");
  });

  it("builds through build-item and maps failures to reasons", async () => {
    const ok = { functions: { invoke: vi.fn().mockResolvedValue({ data: { item: movie }, error: null }) } };
    expect(await buildItem(ok as unknown as SupabaseClient, "movie", "5")).toEqual({ ...movie, community: true });
    expect(ok.functions.invoke).toHaveBeenCalledWith("build-item", { body: { kind: "movie", sourceId: "5" } });
    const limited = {
      functions: { invoke: vi.fn().mockResolvedValue({ data: null, error: { context: { status: 429 } } }) },
    };
    await expect(buildItem(limited as unknown as SupabaseClient, "album", "1")).rejects.toEqual(
      new BuildError("limit"),
    );
  });

  it("labels ranked and unranked pages", () => {
    expect(rankLabel(1412)).toBe("No. 1,412");
    expect(rankLabel(0)).toBe("Suggested");
  });
});
