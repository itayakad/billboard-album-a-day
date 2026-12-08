import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppState } from "../types";
import { Sync, changes, dayRow, merge, profileRow, ratingRows } from "./sync";

const local: AppState = {
  version: 2,
  provider: "spotify",
  unit: "F",
  days: {
    "2026-12-02": { albumId: "a1", heat: 80, game: { guesses: ["a1"], result: "won" } },
    "2026-12-03": { albumId: "a2", late: true },
  },
  albumRatings: { a3: { heat: 40, date: "2026-12-03" } },
  rushmore: ["a1", null, null, null],
};

/** A fake supabase-js client: records upserts, serves rows per table. */
function fakeDb(rows: Record<string, unknown[]> = {}, opts: { session?: string; failAuth?: boolean } = {}) {
  const upserts: Record<string, unknown[]> = {};
  const db = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: opts.session ? { user: { id: opts.session } } : null } })),
      signInAnonymously: vi.fn(async () =>
        opts.failAuth ? { data: {}, error: new Error("off") } : { data: { user: { id: "u-new" } }, error: null },
      ),
    },
    from: (table: string) => {
      const data = rows[table] ?? [];
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: data[0] ?? null, error: null }),
        then: (res: (v: unknown) => void) => res({ data, error: null }),
        upsert: async (r: unknown) => {
          (upserts[table] ??= []).push(...(Array.isArray(r) ? r : [r]));
          return { error: null };
        },
      };
      return q;
    },
  };
  return { db: db as unknown as SupabaseClient, upserts, auth: db.auth };
}

describe("sync", () => {
  it("turns the app state into rows", () => {
    expect(profileRow(local, "u")).toEqual({
      id: "u",
      provider: "spotify",
      unit: "F",
      backdrop: null,
      calendar_covers: false,
      rushmore: ["a1", null, null, null],
    });
    expect(dayRow("2026-12-03", local.days["2026-12-03"], "u")).toEqual({
      user_id: "u",
      date: "2026-12-03",
      album_id: "a2",
      heat: null,
      review: null,
      game: null,
      shuffle: null,
      late: true,
    });
    expect(ratingRows(local, "u")).toEqual([
      { user_id: "u", album_id: "a3", heat: 40, review: null, rated_on: "2026-12-03" },
    ]);
  });

  it("merges: the database fills in what this device lacks, local wins on overlap", () => {
    const m = merge(
      { version: 2, days: { "2026-12-03": { albumId: "a2", heat: 10 } } },
      {
        profile: { id: "u", provider: "apple", unit: null, backdrop: "night", calendar_covers: true, rushmore: null },
        days: [
          dayRow("2026-12-02", { albumId: "a1", heat: 70 }, "u"),
          dayRow("2026-12-03", { albumId: "a2", heat: 99 }, "u"),
        ],
        ratings: [{ user_id: "u", album_id: "a9", heat: 5, review: null, rated_on: "2026-12-01" }],
      },
    );
    expect(m.days["2026-12-02"]).toEqual({ albumId: "a1", heat: 70 });
    expect(m.days["2026-12-03"].heat).toBe(10);
    expect(m.albumRatings).toEqual({ a9: { heat: 5, review: undefined, date: "2026-12-01" } });
    expect([m.provider, m.backdrop, m.calendarCovers]).toEqual(["apple", "night", true]);
  });

  it("finds only the rows that changed", () => {
    const next: AppState = {
      ...local,
      days: { ...local.days, "2026-12-03": { albumId: "a2", heat: 55, late: true } },
    };
    const c = changes(local, next, "u");
    expect(c.days.map((d) => d.date)).toEqual(["2026-12-03"]);
    expect(c.ratings).toEqual([]);
    expect(c.profile).toBeNull();
    expect(changes(local, { ...local, backdrop: "retro" }, "u").profile?.backdrop).toBe("retro");
    expect(c.removedRatings).toEqual([]);
  });

  it("lists album ratings that were cleared", () => {
    const prev: AppState = {
      ...local,
      albumRatings: { a1: { heat: 5, date: "2026-12-01" }, a2: { heat: 9, date: "2026-12-01" } },
    };
    const next: AppState = { ...prev, albumRatings: { a2: { heat: 9, date: "2026-12-01" } } };
    expect(changes(prev, next, "u").removedRatings).toEqual(["a1"]);
  });

  it("signs in anonymously, uploads local data once, then pushes only changes", async () => {
    const { db, upserts, auth } = fakeDb();
    const s = new Sync(db);
    const merged = await s.start(local);
    expect(auth.signInAnonymously).toHaveBeenCalled();
    expect(s.user?.id).toBe("u-new");
    expect(merged?.days).toEqual(local.days);
    expect((upserts.days as { date: string }[]).map((d) => d.date).sort()).toEqual(["2026-12-02", "2026-12-03"]);
    expect(upserts.profiles).toHaveLength(1);
    expect(upserts.album_ratings).toHaveLength(1);

    const next = { ...merged!, days: { ...merged!.days, "2026-12-04": { albumId: "a3", heat: 1 } } };
    expect(await s.push(next)).toBe(true);
    expect((upserts.days as { date: string }[]).at(-1)?.date).toBe("2026-12-04");
    expect(upserts.days).toHaveLength(3);
  });

  it("reuses an existing session and returns null when it can't sign in", async () => {
    const { db, auth } = fakeDb({}, { session: "u-old" });
    await new Sync(db).start(local);
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
    const off = new Sync(fakeDb({}, { failAuth: true }).db);
    expect(await off.start(local)).toBeNull();
    expect(await off.push(local)).toBe(false);
  });
});
