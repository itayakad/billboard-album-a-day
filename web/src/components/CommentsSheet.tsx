import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  deleteComment,
  loadComments,
  MAX_COMMENT,
  postComment,
  REACTIONS,
  setReaction,
  sortComments,
  timeAgo,
  toggleReaction,
  type Comment,
  type CommentSort,
  type Reaction,
} from "../lib/comments";
import { heatColor } from "../lib/heat";
import { formatTemp, useUnit } from "../lib/units";
import type { BackdropId } from "../types";
import { Sheet } from "./Sheet";

interface Props {
  db: SupabaseClient | null;
  albumId: string;
  onClose: () => void;
  /** Called after the thread changes, so the Comments button's count can refresh. */
  onChange?: () => void;
  theme?: BackdropId;
  vars?: Record<string, string>;
}

/**
 * The album's comment thread: one flat feed with a composer at the bottom, sorted by the toggle beside the
 * title: 🔥 most reactions, or 🕒 most recent (the default).
 */
export function CommentsSheet({ db, albumId, onClose, onChange, theme = "sunset", vars }: Props) {
  const unit = useUnit();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // the comment showing its emoji picker ("react"), or, held, its Delete button ("delete", mine only)
  const [open, setOpen] = useState<{ id: string; kind: "react" | "delete" } | null>(null);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const refresh = useCallback(async () => {
    if (!db) return;
    try {
      setComments(await loadComments(db, albumId));
      setError(null);
    } catch {
      setError("Couldn't load comments.");
    }
  }, [db, albumId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const [sort, setSort] = useState<CommentSort>("recent");
  const shown = comments && sortComments(comments, sort);
  const count = comments?.length ?? 0;
  // back to the top (where new comments land) when the order changes or a comment is added
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = 0;
  }, [sort, count]);

  const act = async (fn: () => Promise<void>) => {
    try {
      await fn();
      onChange?.();
    } catch {
      setError("Something went wrong. Try again.");
    }
    await refresh();
  };

  const send = async () => {
    if (!db || !draft.trim() || sending) return;
    setSending(true);
    await act(() => postComment(db, albumId, draft, replyTo?.id ?? null));
    setDraft("");
    setReplyTo(null);
    setSending(false);
  };

  const react = (c: Comment, emoji: Reaction) => {
    if (!db) return;
    const on = !c.reactions.find((r) => r.emoji === emoji)?.mine;
    setComments(
      (cs) => cs && cs.map((x) => (x.id === c.id ? { ...x, reactions: toggleReaction(x.reactions, emoji) } : x)),
    );
    setOpen(null);
    void act(() => setReaction(db, c.id, emoji, on));
  };

  return (
    <Sheet
      title="Comments"
      action={
        <div className="comment-sort" role="group" aria-label="Sort comments">
          <button aria-label="Most reactions" aria-pressed={sort === "hot"} onClick={() => setSort("hot")}>
            {FLAME}
          </button>
          <button aria-label="Most recent" aria-pressed={sort === "recent"} onClick={() => setSort("recent")}>
            {CLOCK}
          </button>
        </div>
      }
      onClose={onClose}
      className={`cal-sheet comments-sheet theme-${theme}`}
      style={vars as CSSProperties}
    >
      <div className="comments" ref={feed}>
        {!db ? (
          <p className="comments-empty">Can't reach the server right now.</p>
        ) : comments === null ? (
          <p className="comments-empty">{error ?? "Loading…"}</p>
        ) : !shown || shown.length === 0 ? (
          <p className="comments-empty">No comments yet. Start the conversation.</p>
        ) : (
          <ol className="comment-list">
            {shown.map((c) => (
              <CommentRow
                key={c.id}
                c={c}
                unit={unit}
                open={open?.id === c.id ? open.kind : null}
                onToggle={(kind) => setOpen(open?.id === c.id && open.kind === kind ? null : { id: c.id, kind })}
                onReact={(e) => react(c, e)}
                onReply={() => {
                  setReplyTo(c);
                  setOpen(null);
                  input.current?.focus();
                }}
                onDelete={() => {
                  setOpen(null);
                  if (db) void act(() => deleteComment(db, c.id));
                }}
              />
            ))}
          </ol>
        )}
      </div>
      {error && comments !== null && <p className="comments-error">{error}</p>}
      <form
        className="comment-compose"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {replyTo && (
          <div className="compose-reply">
            <span>
              Replying to <b>{replyTo.handle}</b>
            </span>
            <button type="button" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>
              ✕
            </button>
          </div>
        )}
        <div className="compose-row">
          <textarea
            ref={input}
            rows={1}
            maxLength={MAX_COMMENT}
            placeholder={db ? "Add a comment…" : "Offline"}
            aria-label="Comment"
            value={draft}
            disabled={!db}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <button type="submit" className="compose-send" disabled={!db || !draft.trim() || sending}>
            Send
          </button>
        </div>
      </form>
    </Sheet>
  );
}

const FLAME = (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.2 2.2-5.3 3.7-7.3.4 2 1.4 3.2 2.6 3.7.1-3 1.4-5.6 3.4-7.2.2 2.9 1.4 4.4 2.5 6 .9 1.4 1.8 2.9 1.8 4.8 0 3.6-2.6 6.2-6.5 6.2Z" />
  </svg>
);
const CLOCK = (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
const SMILE = (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
  </svg>
);
const TRASH = (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);
const REPLY = (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 6 6v4" />
  </svg>
);

/**
 * One comment: name, heat and time, with React and Reply (Delete on your own) buttons at the right of that
 * row; the bubble (quoting the comment it replies to); reaction counts. Delete asks once more before it goes.
 */
function CommentRow({
  c,
  unit,
  open,
  onToggle,
  onReact,
  onReply,
  onDelete,
}: {
  c: Comment;
  unit: ReturnType<typeof useUnit>;
  open: "react" | "delete" | null;
  onToggle: (kind: "react" | "delete") => void;
  onReact: (e: Reaction) => void;
  onReply: () => void;
  onDelete: () => void;
}) {
  return (
    <li className={`comment${c.mine ? " mine" : ""}${open === "delete" ? " open" : ""}`}>
      <div className="comment-head">
        <span className="comment-handle">{c.handle}</span>
        {c.heat !== null && (
          <span className="comment-heat" style={{ color: heatColor(c.heat) }} title="Their heat for this album">
            {formatTemp(c.heat, unit)}
          </span>
        )}
        <time className="comment-time" dateTime={c.createdAt}>
          {timeAgo(c.createdAt)}
        </time>
        {!c.deleted && (
          <span className="comment-tools">
            <button
              className={open === "react" ? "comment-tool on" : "comment-tool"}
              aria-label="React"
              aria-expanded={open === "react"}
              onClick={() => onToggle("react")}
            >
              {SMILE}
            </button>
            {c.mine ? (
              <button
                className={open === "delete" ? "comment-tool on" : "comment-tool"}
                aria-label="Delete"
                aria-expanded={open === "delete"}
                onClick={() => onToggle("delete")}
              >
                {TRASH}
              </button>
            ) : (
              <button className="comment-tool" aria-label="Reply" onClick={onReply}>
                {REPLY}
              </button>
            )}
          </span>
        )}
      </div>
      <div className="comment-bubble">
        {c.replyTo && (
          <div className="comment-quote">
            <b>{c.replyTo.handle}</b>
            <span>{c.replyTo.body ?? "Deleted comment"}</span>
          </div>
        )}
        <p className={c.deleted ? "comment-body deleted" : "comment-body"}>{c.deleted ? "Comment deleted" : c.body}</p>
      </div>
      {c.reactions.length > 0 && (
        <div className="comment-reactions">
          {c.reactions.map((r) => (
            <button
              key={r.emoji}
              className={r.mine ? "reaction mine" : "reaction"}
              aria-pressed={r.mine}
              aria-label={`${r.emoji} ${r.count}`}
              onClick={() => onReact(r.emoji)}
            >
              {r.emoji} {r.count}
            </button>
          ))}
        </div>
      )}
      {open === "react" && (
        <div className="comment-actions reaction-picker" role="menu" aria-label="Reactions">
          {REACTIONS.map((e) => (
            <button key={e} role="menuitem" aria-label={`React ${e}`} onClick={() => onReact(e)}>
              {e}
            </button>
          ))}
        </div>
      )}
      {open === "delete" && (
        <div className="comment-actions comment-action-row" role="menu">
          <button role="menuitem" className="danger" onClick={onDelete}>
            Delete comment
          </button>
        </div>
      )}
    </li>
  );
}
