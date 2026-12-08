import { describe, expect, it, vi } from "vitest";
import {
  commentCount,
  deleteComment,
  loadComments,
  postComment,
  reportComment,
  setReaction,
  timeAgo,
  toggleReaction,
  type ReactionCount,
} from "./comments";

/** A fake Supabase client recording calls; every query resolves to `result`. */
function fakeDb(result: { data?: unknown; error?: unknown } = {}) {
  const calls: unknown[][] = [];
  const res = { data: result.data ?? null, error: result.error ?? null };
  const chain: Record<string, unknown> = {};
  for (const m of ["insert", "delete", "eq"]) {
    chain[m] = (...a: unknown[]) => {
      calls.push([m, ...a]);
      return chain;
    };
  }
  chain.then = (ok: (v: unknown) => unknown) => Promise.resolve(res).then(ok);
  const db = {
    rpc: vi.fn(async (...a: unknown[]) => (calls.push(["rpc", ...a]), res)),
    from: (t: string) => (calls.push(["from", t]), chain),
  };
  return { db: db as never, calls };
}

describe("comments api", () => {
  it("loads the thread and the count through the database functions", async () => {
    const { db, calls } = fakeDb({ data: [{ id: "c1" }] });
    expect(await loadComments(db, "a1")).toEqual([{ id: "c1" }]);
    expect(calls).toContainEqual(["rpc", "album_comments", { p_album: "a1" }]);
    const counted = fakeDb({ data: 4 });
    expect(await commentCount(counted.db, "a1")).toBe(4);
  });

  it("throws database errors", async () => {
    const { db } = fakeDb({ error: { message: "nope" } });
    await expect(loadComments(db, "a1")).rejects.toEqual({ message: "nope" });
  });

  it("posts trimmed comments and replies, and skips empty ones", async () => {
    const { db, calls } = fakeDb();
    await postComment(db, "a1", "  hi  ", "c9");
    expect(calls).toContainEqual(["insert", { album_id: "a1", body: "hi", reply_to: "c9" }]);
    const empty = fakeDb();
    await postComment(empty.db, "a1", "   ", null);
    expect(empty.calls).toEqual([]);
  });

  it("adds and removes my reaction", async () => {
    const { db, calls } = fakeDb();
    await setReaction(db, "c1", "🔥", true);
    expect(calls).toContainEqual(["insert", { comment_id: "c1", emoji: "🔥" }]);
    await setReaction(db, "c1", "🔥", false);
    expect(calls).toContainEqual(["eq", "comment_id", "c1"]);
    expect(calls).toContainEqual(["eq", "emoji", "🔥"]);
  });

  it("deletes through delete_comment and treats a repeat report as done", async () => {
    const { db, calls } = fakeDb();
    await deleteComment(db, "c1");
    expect(calls).toContainEqual(["rpc", "delete_comment", { p_id: "c1" }]);
    await expect(reportComment(fakeDb({ error: { code: "23505" } }).db, "c1")).resolves.toBeUndefined();
    await expect(reportComment(fakeDb({ error: { code: "42501" } }).db, "c1")).rejects.toBeTruthy();
  });
});

describe("toggleReaction", () => {
  const list: ReactionCount[] = [
    { emoji: "🔥", count: 2, mine: false },
    { emoji: "😂", count: 1, mine: true },
  ];
  it("adds mine to an existing count, or a new emoji", () => {
    expect(toggleReaction(list, "🔥")[0]).toEqual({ emoji: "🔥", count: 3, mine: true });
    expect(toggleReaction(list, "👍").at(-1)).toEqual({ emoji: "👍", count: 1, mine: true });
  });
  it("removes mine, dropping the emoji when it was the only one", () => {
    expect(toggleReaction(list, "😂")).toEqual([list[0]]);
    expect(toggleReaction([{ emoji: "🔥", count: 3, mine: true }], "🔥")).toEqual([
      { emoji: "🔥", count: 2, mine: false },
    ]);
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-12-08T15:00:00Z");
  it("counts up from now to days", () => {
    expect(timeAgo("2026-12-08T14:59:30Z", now)).toBe("now");
    expect(timeAgo("2026-12-08T14:55:00Z", now)).toBe("5m");
    expect(timeAgo("2026-12-08T12:00:00Z", now)).toBe("3h");
    expect(timeAgo("2026-12-06T15:00:00Z", now)).toBe("2d");
  });
  it("shows a date after a week, with the year when it differs", () => {
    expect(timeAgo("2026-11-20T15:00:00Z", now)).toBe("Nov 20");
    expect(timeAgo("2025-11-20T15:00:00Z", now)).toBe("Nov 20, 2025");
  });
});
