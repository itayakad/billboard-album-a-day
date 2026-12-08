import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  deleteComment,
  loadComments,
  MAX_COMMENT,
  postComment,
  REACTIONS,
  reportComment,
  setReaction,
  timeAgo,
  toggleReaction,
  type Comment,
  type Reaction,
} from "../lib/comments";
import { heatColor } from "../lib/heat";
import { formatTemp, useUnit } from "../lib/units";
import type { BackdropId } from "../types";
import { Sheet } from "./Sheet";

/** How long to hold a comment to open its actions (reactions, reply, delete/report), like Sleeper. */
export const HOLD_MS = 450;

interface Props {
  db: SupabaseClient | null;
  albumId: string;
  title: string;
  onClose: () => void;
  /** Called after the thread changes, so the Comments button's count can refresh. */
  onChange?: () => void;
  theme?: BackdropId;
  vars?: Record<string, string>;
}

/** The album's comment thread: one flat feed, oldest first, with a composer at the bottom. */
export function CommentsSheet({ db, albumId, title, onClose, onChange, theme = "sunset", vars }: Props) {
  const unit = useUnit();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null); // comment whose actions are showing
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [reported, setReported] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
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

  const count = comments?.length ?? 0;
  // braces: newer browsers return a Promise from scrollIntoView, which React would take as a cleanup
  useEffect(() => {
    void end.current?.scrollIntoView?.({ block: "end" });
  }, [count]);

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
      subtitle={title}
      onClose={onClose}
      className={`cal-sheet comments-sheet theme-${theme}`}
      style={vars as CSSProperties}
    >
      <div className="comments">
        {!db ? (
          <p className="comments-empty">Can't reach the server right now.</p>
        ) : comments === null ? (
          <p className="comments-empty">{error ?? "Loading…"}</p>
        ) : comments.length === 0 ? (
          <p className="comments-empty">No comments yet. Start the conversation.</p>
        ) : (
          <ol className="comment-list">
            {comments.map((c) => (
              <CommentRow
                key={c.id}
                c={c}
                unit={unit}
                open={open === c.id}
                reported={reported === c.id}
                onHold={() => !c.deleted && setOpen(open === c.id ? null : c.id)}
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
                onReport={() => {
                  setOpen(null);
                  setReported(c.id);
                  if (db) void act(() => reportComment(db, c.id));
                }}
              />
            ))}
          </ol>
        )}
        <div ref={end} />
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

function CommentRow({
  c,
  unit,
  open,
  reported,
  onHold,
  onReact,
  onReply,
  onDelete,
  onReport,
}: {
  c: Comment;
  unit: ReturnType<typeof useUnit>;
  open: boolean;
  reported: boolean;
  onHold: () => void;
  onReact: (e: Reaction) => void;
  onReply: () => void;
  onDelete: () => void;
  onReport: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <li className={`comment${c.mine ? " mine" : ""}${open ? " open" : ""}`}>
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
      </div>
      <div
        className="comment-bubble"
        role="button"
        tabIndex={0}
        aria-label={`Comment by ${c.handle}. Hold for actions`}
        onPointerDown={() => {
          cancel();
          timer.current = setTimeout(onHold, HOLD_MS);
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => {
          e.preventDefault();
          cancel();
          onHold();
        }}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onHold())}
      >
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
      {reported && <p className="comment-note">Reported. Thanks.</p>}
      {open && (
        <div className="comment-actions" role="menu">
          <div className="reaction-picker">
            {REACTIONS.map((e) => (
              <button key={e} role="menuitem" aria-label={`React ${e}`} onClick={() => onReact(e)}>
                {e}
              </button>
            ))}
          </div>
          <div className="comment-action-row">
            <button role="menuitem" onClick={onReply}>
              Reply
            </button>
            {c.mine ? (
              <button role="menuitem" className="danger" onClick={onDelete}>
                Delete
              </button>
            ) : (
              <button role="menuitem" onClick={onReport}>
                Report
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
