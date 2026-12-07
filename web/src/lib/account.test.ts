import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountOf, redirectTo, signInEmail, signInGoogle, signOut } from "./account";

const err = (message: string) => ({ message });

function fakeAuth(o: { anonymous?: boolean; link?: string; update?: string; otp?: string; oauth?: string } = {}) {
  const auth = {
    getUser: vi.fn(async () => ({ data: { user: { id: "u", is_anonymous: o.anonymous ?? true } } })),
    linkIdentity: vi.fn(async () => ({ data: {}, error: o.link ? err(o.link) : null })),
    signInWithOAuth: vi.fn(async () => ({ data: {}, error: o.oauth ? err(o.oauth) : null })),
    updateUser: vi.fn(async () => ({ data: {}, error: o.update ? err(o.update) : null })),
    signInWithOtp: vi.fn(async () => ({ data: {}, error: o.otp ? err(o.otp) : null })),
    signOut: vi.fn(async () => ({ error: null })),
  };
  return { auth, db: { auth } as unknown as SupabaseClient };
}

describe("accountOf", () => {
  it("maps the user", () => {
    expect(accountOf(null)).toBeNull();
    expect(accountOf({ is_anonymous: true, email: "" } as never)).toEqual({ anonymous: true, email: null });
    expect(accountOf({ is_anonymous: false, email: "a@b.co" } as never)).toEqual({ anonymous: false, email: "a@b.co" });
  });
  it("redirects back to the app root", () => {
    expect(redirectTo()).toBe(window.location.origin + import.meta.env.BASE_URL);
  });
});

describe("signInGoogle", () => {
  it("links Google to the anonymous account", async () => {
    const { auth, db } = fakeAuth();
    expect(await signInGoogle(db)).toBeNull();
    expect(auth.linkIdentity).toHaveBeenCalledWith(expect.objectContaining({ provider: "google" }));
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });
  it("signs in to the existing account when that Google account is already used", async () => {
    const { auth, db } = fakeAuth({ link: "Identity is already linked to another user" });
    expect(await signInGoogle(db)).toBeNull();
    expect(auth.signInWithOAuth).toHaveBeenCalledOnce();
  });
  it("returns other errors", async () => {
    const { auth, db } = fakeAuth({ link: "Manual linking is disabled" });
    expect(await signInGoogle(db)).toBe("Manual linking is disabled");
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });
});

describe("signInEmail", () => {
  it("rejects a bad address", async () => {
    const { auth, db } = fakeAuth();
    expect(await signInEmail(db, "nope")).toBe("Enter a valid email.");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it("adds the email to the anonymous account", async () => {
    const { auth, db } = fakeAuth();
    expect(await signInEmail(db, " a@b.co ")).toBe("Check a@b.co for a link to confirm.");
    expect(auth.updateUser).toHaveBeenCalledWith({ email: "a@b.co" }, expect.anything());
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });
  it("sends a sign-in link when the email already has an account", async () => {
    const { auth, db } = fakeAuth({ update: "A user with this email address has already been registered" });
    expect(await signInEmail(db, "a@b.co")).toBe("Check a@b.co for a sign-in link.");
    expect(auth.signInWithOtp).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.co" }));
  });
  it("reports send errors", async () => {
    const { db } = fakeAuth({ anonymous: false, otp: "rate limited" });
    expect(await signInEmail(db, "a@b.co")).toBe("rate limited");
  });
});

it("signOut signs out", async () => {
  const { auth, db } = fakeAuth();
  await signOut(db);
  expect(auth.signOut).toHaveBeenCalledOnce();
});
