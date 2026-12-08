import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Per-album comments, Sleeper-style: one flat thread per album (shared by every day it shows up), replies
 * quote the comment they answer, emoji reactions, delete your own. The database side is
 * supabase/migrations/20261208150000_comments.sql; reads go through album_comments(), which adds each author's
 * handle (email before the @ when signed in, else "listener-1234") and their heat for the album.
 */

export const REACTIONS = ["👍", "❤️", "😂", "🔥", "😮", "😢"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const MAX_COMMENT = 1000;

export interface ReactionCount {
  emoji: Reaction;
  count: number;
  mine: boolean;
}

export interface Comment {
  id: string;
  /** null once deleted */
  body: string | null;
  deleted: boolean;
  createdAt: string;
  handle: string;
  /** The author's heat for this album (0-100), if they've rated it. */
  heat: number | null;
  mine: boolean;
  replyTo: { id: string; handle: string; body: string | null } | null;
  reactions: ReactionCount[];
}

export async function loadComments(db: SupabaseClient, albumId: string): Promise<Comment[]> {
  const { data, error } = await db.rpc("album_comments", { p_album: albumId });
  if (error) throw error;
  // deleted comments leave the thread; replies to them still quote them as "Deleted comment"
  return ((data ?? []) as Comment[]).filter((c) => !c.deleted);
}

export async function commentCount(db: SupabaseClient, albumId: string): Promise<number> {
  const { data, error } = await db.rpc("comment_count", { p_album: albumId });
  if (error) throw error;
  return (data as number) ?? 0;
}

export async function postComment(
  db: SupabaseClient,
  albumId: string,
  body: string,
  replyTo: string | null,
): Promise<void> {
  const text = body.trim().slice(0, MAX_COMMENT);
  if (!text) return;
  const { error } = await db.from("comments").insert({ album_id: albumId, body: text, reply_to: replyTo });
  if (error) throw error;
}

export async function setReaction(db: SupabaseClient, commentId: string, emoji: Reaction, on: boolean): Promise<void> {
  const t = db.from("comment_reactions");
  const { error } = on
    ? await t.insert({ comment_id: commentId, emoji })
    : await t.delete().eq("comment_id", commentId).eq("emoji", emoji);
  if (error) throw error;
}

export async function deleteComment(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.rpc("delete_comment", { p_id: id });
  if (error) throw error;
}

/** Toggle my reaction on a comment's counts (for showing it before the server answers). */
export function toggleReaction(list: ReactionCount[], emoji: Reaction): ReactionCount[] {
  const cur = list.find((r) => r.emoji === emoji);
  if (!cur) return [...list, { emoji, count: 1, mine: true }];
  if (!cur.mine) return list.map((r) => (r === cur ? { ...r, count: r.count + 1, mine: true } : r));
  return cur.count <= 1
    ? list.filter((r) => r !== cur)
    : list.map((r) => (r === cur ? { ...r, count: r.count - 1, mine: false } : r));
}

export type CommentSort = "hot" | "recent";

/** "recent": newest first. "hot": most reactions first (newest first among ties). */
export function sortComments(list: Comment[], by: CommentSort): Comment[] {
  const time = (c: Comment) => new Date(c.createdAt).getTime();
  const total = (c: Comment) => c.reactions.reduce((n, r) => n + r.count, 0);
  return [...list].sort((a, b) => (by === "hot" ? total(b) - total(a) : 0) || time(b) - time(a));
}

/** "now", "5m", "3h", "2d", then "Dec 3" (and the year once it's not this year). */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const t = new Date(iso);
  const s = Math.max(0, (now.getTime() - t.getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (t.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return t.toLocaleDateString("en-US", opts);
}
