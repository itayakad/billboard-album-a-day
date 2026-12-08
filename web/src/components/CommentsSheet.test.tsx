import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Comment } from "../lib/comments";
import { CommentsSheet, HOLD_MS } from "./CommentsSheet";

const api = vi.hoisted(() => ({
  loadComments: vi.fn(),
  postComment: vi.fn(),
  setReaction: vi.fn(),
  deleteComment: vi.fn(),
  reportComment: vi.fn(),
}));
vi.mock("../lib/comments", async (orig) => ({ ...(await orig<typeof import("../lib/comments")>()), ...api }));

const db = {} as never;
const comment = (over: Partial<Comment> = {}): Comment => ({
  id: "c1",
  body: "this album slaps",
  deleted: false,
  createdAt: new Date().toISOString(),
  handle: "itay",
  heat: 90,
  mine: false,
  replyTo: null,
  reactions: [],
  ...over,
});

function setup(list: Comment[]) {
  api.loadComments.mockResolvedValue(list);
  const onChange = vi.fn();
  render(<CommentsSheet db={db} albumId="a1" title="Loose · Nelly Furtado" onClose={() => {}} onChange={onChange} />);
  return { onChange };
}

/** Long-press a comment's bubble to open its actions. */
function hold(name: RegExp) {
  vi.useFakeTimers();
  fireEvent.pointerDown(screen.getByRole("button", { name }));
  act(() => vi.advanceTimersByTime(HOLD_MS));
  vi.useRealTimers();
}

describe("CommentsSheet", () => {
  beforeEach(() => {
    for (const f of Object.values(api)) f.mockReset();
    for (const f of [api.postComment, api.setReaction, api.deleteComment, api.reportComment])
      f.mockResolvedValue(undefined);
  });

  it("shows the empty state", async () => {
    setup([]);
    expect(await screen.findByText(/No comments yet/)).toBeInTheDocument();
  });

  it("shows handle, heat and body, and quotes the comment a reply answers", async () => {
    setup([
      comment(),
      comment({
        id: "c2",
        body: "agreed",
        handle: "dana",
        heat: null,
        replyTo: { id: "c1", handle: "itay", body: "this album slaps" },
      }),
      comment({ id: "c3", body: null, deleted: true, heat: null }),
    ]);
    expect(await screen.findByText("agreed")).toBeInTheDocument();
    expect(screen.getByText("105°F")).toBeInTheDocument(); // heat 90, US default unit
    expect(screen.getAllByText("this album slaps")).toHaveLength(2); // the comment and its quote
    expect(screen.getByText("Comment deleted")).toBeInTheDocument();
  });

  it("posts a comment and refreshes", async () => {
    const { onChange } = setup([]);
    await screen.findByText(/No comments yet/);
    fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), { target: { value: "first" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(api.postComment).toHaveBeenCalledWith(db, "a1", "first", null));
    expect(onChange).toHaveBeenCalled();
    expect(api.loadComments).toHaveBeenCalledTimes(2);
  });

  it("holds a comment to reply to it", async () => {
    setup([comment()]);
    await screen.findByText("this album slaps");
    hold(/Comment by itay/);
    fireEvent.click(screen.getByRole("menuitem", { name: "Reply" }));
    expect(screen.getByText(/Replying to/)).toHaveTextContent("Replying to itay");
    fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), { target: { value: "same" } });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Comment" }), { key: "Enter" });
    await waitFor(() => expect(api.postComment).toHaveBeenCalledWith(db, "a1", "same", "c1"));
  });

  it("reacts from the picker, and toggles from the counts", async () => {
    setup([comment({ reactions: [{ emoji: "😂", count: 2, mine: false }] })]);
    await screen.findByText("this album slaps");
    hold(/Comment by itay/);
    fireEvent.click(screen.getByRole("menuitem", { name: "React 🔥" }));
    expect(screen.getByRole("button", { name: "🔥 1" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(api.setReaction).toHaveBeenCalledWith(db, "c1", "🔥", true));
    fireEvent.click(screen.getByRole("button", { name: "😂 2" }));
    await waitFor(() => expect(api.setReaction).toHaveBeenCalledWith(db, "c1", "😂", true));
  });

  it("offers Delete on my comments and Report on others'", async () => {
    setup([comment({ mine: true }), comment({ id: "c2", handle: "dana", body: "meh" })]);
    await screen.findByText("meh");
    hold(/Comment by itay/);
    expect(screen.queryByRole("menuitem", { name: "Report" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    await waitFor(() => expect(api.deleteComment).toHaveBeenCalledWith(db, "c1"));
    hold(/Comment by dana/);
    fireEvent.click(screen.getByRole("menuitem", { name: "Report" }));
    await waitFor(() => expect(api.reportComment).toHaveBeenCalledWith(db, "c2"));
    expect(screen.getByText("Reported. Thanks.")).toBeInTheDocument();
  });

  it("survives scrollIntoView returning a Promise (newer browsers)", async () => {
    const orig = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = (() => Promise.resolve()) as never;
    setup([comment()]);
    expect(await screen.findByText("this album slaps")).toBeInTheDocument();
    Element.prototype.scrollIntoView = orig;
  });

  it("says so when offline", () => {
    render(<CommentsSheet db={null} albumId="a1" title="x" onClose={() => {}} />);
    expect(screen.getByText(/Can't reach the server/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Comment" })).toBeDisabled();
  });
});
