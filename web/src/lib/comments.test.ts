import { describe, expect, it, vi } from "vitest";
import {
  commentCount,
  deleteComment,
  loadComments,
  postComment,
  setReaction,
  sortComments,
  timeAgo,
  toggleReaction,
  type Comment,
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

  it("leaves deleted comments out of the thread", async () => {
    const { db } = fakeDb({
      data: [
        { id: "c1", deleted: true },
        { id: "c2", deleted: false },
      ],
    });
    expect(await loadComments(db, "a1")).toEqual([{ id: "c2", deleted: false }]);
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

  it("deletes through delete_comment", async () => {
    const { db, calls } = fakeDb();
    await deleteComment(db, "c1");
    expect(calls).toContainEqual(["rpc", "delete_comment", { p_id: "c1" }]);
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

describe("sortComments", () => {
  const c = (id: string, minute: number, reactions: number[]): Comment => ({
    id,
    body: id,
    deleted: false,
    createdAt: `2026-12-08T15:${String(minute).padStart(2, "0")}:00Z`,
    handle: "x",
    heat: null,
    mine: false,
    replyTo: null,
    reactions: reactions.map((n, i) => ({ emoji: (["👍", "🔥"] as const)[i], count: n, mine: false })),
  });
  const list = [c("old-hot", 1, [3, 2]), c("new", 9, []), c("mid", 5, [1]), c("mid-tie", 6, [1])];
  it("puts the newest first", () => {
    expect(sortComments(list, "recent").map((x) => x.id)).toEqual(["new", "mid-tie", "mid", "old-hot"]);
  });
  it("puts the most reactions first, newest first among ties", () => {
    expect(sortComments(list, "hot").map((x) => x.id)).toEqual(["old-hot", "mid-tie", "mid", "new"]);
  });
});
