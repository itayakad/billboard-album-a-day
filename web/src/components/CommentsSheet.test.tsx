import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Comment } from "../lib/comments";
import { CommentsSheet } from "./CommentsSheet";

const api = vi.hoisted(() => ({
  loadComments: vi.fn(),
  postComment: vi.fn(),
  setReaction: vi.fn(),
  deleteComment: vi.fn(),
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
  render(<CommentsSheet db={db} albumId="a1" onClose={() => {}} onChange={onChange} />);
  return { onChange };
}

describe("CommentsSheet", () => {
  beforeEach(() => {
    for (const f of Object.values(api)) f.mockReset();
    for (const f of [api.postComment, api.setReaction, api.deleteComment]) f.mockResolvedValue(undefined);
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

  it("puts the time, React and Reply on the name row", async () => {
    setup([comment()]);
    await screen.findByText("this album slaps");
    const head = screen.getByText("itay").parentElement!;
    expect(head).toHaveTextContent("now");
    expect(head.querySelector("[aria-label=React]")).toBeTruthy();
    expect(head.querySelector("[aria-label=Reply]")).toBeTruthy();
  });

  it("replies from the Reply button", async () => {
    setup([comment()]);
    await screen.findByText("this album slaps");
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));
    expect(screen.getByText(/Replying to/)).toHaveTextContent("Replying to itay");
    fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), { target: { value: "same" } });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Comment" }), { key: "Enter" });
    await waitFor(() => expect(api.postComment).toHaveBeenCalledWith(db, "a1", "same", "c1"));
  });

  it("reacts from the picker, and toggles from the counts", async () => {
    setup([comment({ reactions: [{ emoji: "😂", count: 2, mine: false }] })]);
    await screen.findByText("this album slaps");
    fireEvent.click(screen.getByRole("button", { name: "React" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "React 🔥" }));
    expect(screen.queryByRole("menu", { name: "Reactions" })).toBeNull();
    expect(screen.getByRole("button", { name: "🔥 1" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(api.setReaction).toHaveBeenCalledWith(db, "c1", "🔥", true));
    fireEvent.click(screen.getByRole("button", { name: "😂 2" }));
    await waitFor(() => expect(api.setReaction).toHaveBeenCalledWith(db, "c1", "😂", true));
  });

  it("has Delete instead of Reply on my comments, and asks before deleting", async () => {
    setup([comment({ mine: true }), comment({ id: "c2", handle: "dana", body: "meh" })]);
    await screen.findByText("meh");
    expect(screen.getAllByRole("button", { name: "Reply" })).toHaveLength(1); // only on dana's
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(api.deleteComment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete comment" }));
    await waitFor(() => expect(api.deleteComment).toHaveBeenCalledWith(db, "c1"));
    expect(screen.queryByText(/Report/)).toBeNull();
  });

  it("sorts by most recent by default, or by most reactions", async () => {
    setup([
      comment({
        id: "c1",
        body: "older, loved",
        createdAt: "2026-12-08T10:00:00Z",
        reactions: [{ emoji: "🔥", count: 4, mine: false }],
      }),
      comment({ id: "c2", body: "newer", createdAt: "2026-12-08T11:00:00Z" }),
    ]);
    await screen.findByText("newer");
    const order = () => [...document.querySelectorAll(".comment-body")].map((e) => e.textContent);
    expect(screen.getByRole("button", { name: "Most recent" })).toHaveAttribute("aria-pressed", "true");
    expect(order()).toEqual(["newer", "older, loved"]);
    fireEvent.click(screen.getByRole("button", { name: "Most reactions" }));
    expect(order()).toEqual(["older, loved", "newer"]);
  });

  it("doesn't repeat the album's title and artist", async () => {
    setup([]);
    await screen.findByText(/No comments yet/);
    expect(document.querySelector(".sheet-sub")).toBeNull();
  });

  it("says so when offline", () => {
    render(<CommentsSheet db={null} albumId="a1" onClose={() => {}} />);
    expect(screen.getByText(/Can't reach the server/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Comment" })).toBeDisabled();
  });
});
