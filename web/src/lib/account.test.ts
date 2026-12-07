import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  accountOf,
  checkForm,
  forgotPassword,
  friendly,
  isRecoveryLink,
  redirectTo,
  setPassword,
  signIn,
  signInGoogle,
  signOut,
  signUp,
} from "./account";

const err = (message: string) => ({ message });

interface Opts {
  anonymous?: boolean;
  link?: string;
  oauth?: string;
  password?: string;
  signUp?: { error?: string; session?: boolean; identities?: unknown[] };
  reset?: string;
  update?: string;
}

function fakeAuth(o: Opts = {}) {
  const auth = {
    getUser: vi.fn(async () => ({ data: { user: { id: "u", is_anonymous: o.anonymous ?? true } } })),
    linkIdentity: vi.fn(async () => ({ data: {}, error: o.link ? err(o.link) : null })),
    signInWithOAuth: vi.fn(async () => ({ data: {}, error: o.oauth ? err(o.oauth) : null })),
    signInWithPassword: vi.fn(async () => ({ data: {}, error: o.password ? err(o.password) : null })),
    signUp: vi.fn(async () => ({
      data: {
        session: o.signUp?.session ? {} : null,
        user: { identities: o.signUp?.identities ?? [{ id: "i" }] },
      },
      error: o.signUp?.error ? err(o.signUp.error) : null,
    })),
    resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: o.reset ? err(o.reset) : null })),
    updateUser: vi.fn(async () => ({ data: {}, error: o.update ? err(o.update) : null })),
    signOut: vi.fn(async () => ({ error: null })),
  };
  return { auth, db: { auth } as unknown as SupabaseClient };
}

describe("helpers", () => {
  it("maps the user", () => {
    expect(accountOf(null)).toBeNull();
    expect(accountOf({ is_anonymous: true, email: "" } as never)).toEqual({ anonymous: true, email: null });
    expect(accountOf({ is_anonymous: false, email: "a@b.co" } as never)).toEqual({ anonymous: false, email: "a@b.co" });
  });
  it("redirects back to the app root", () => {
    expect(redirectTo()).toBe(window.location.origin + import.meta.env.BASE_URL);
  });
  it("spots password-reset links", () => {
    expect(isRecoveryLink("#access_token=x&type=recovery")).toBe(true);
    expect(isRecoveryLink("#type=recovery&access_token=x")).toBe(true);
    expect(isRecoveryLink("#access_token=x&type=signup")).toBe(false);
    expect(isRecoveryLink("")).toBe(false);
  });
  it("checks the form", () => {
    expect(checkForm("nope", "longenough")).toBe("Enter a valid email.");
    expect(checkForm("a@b.co", "short")).toMatch(/at least 8/);
    expect(checkForm(" a@b.co ", "longenough")).toBeNull();
    expect(checkForm("a@b.co", null)).toBeNull();
  });
  it("rewords common errors", () => {
    expect(friendly("Invalid login credentials")).toBe("Wrong email or password.");
    expect(friendly("Email not confirmed")).toMatch(/Confirm your email/);
    expect(friendly("User already registered")).toMatch(/Sign in instead/);
    expect(friendly("something else")).toBe("something else");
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

describe("email and password", () => {
  it("signs in", async () => {
    const { auth, db } = fakeAuth();
    expect(await signIn(db, " a@b.co ", "longenough")).toBeNull();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "a@b.co", password: "longenough" });
  });
  it("validates before calling Supabase", async () => {
    const { auth, db } = fakeAuth();
    expect(await signIn(db, "a@b.co", "short")).toMatch(/at least 8/);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it("reports a wrong password", async () => {
    const { db } = fakeAuth({ password: "Invalid login credentials" });
    expect(await signIn(db, "a@b.co", "longenough")).toBe("Wrong email or password.");
  });
  it("signs up and asks to confirm the email", async () => {
    const { auth, db } = fakeAuth();
    expect(await signUp(db, "a@b.co", "longenough")).toMatch(/sent a link to a@b.co/);
    expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.co", password: "longenough" }));
  });
  it("signs up straight in when no confirmation is needed", async () => {
    const { db } = fakeAuth({ signUp: { session: true } });
    expect(await signUp(db, "a@b.co", "longenough")).toBeNull();
  });
  it("says when the email already has an account", async () => {
    const { db } = fakeAuth({ signUp: { identities: [] } });
    expect(await signUp(db, "a@b.co", "longenough")).toMatch(/Sign in instead/);
  });
  it("sends a reset link", async () => {
    const { auth, db } = fakeAuth();
    expect(await forgotPassword(db, "a@b.co")).toMatch(/reset link/);
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.co", expect.anything());
    expect(await forgotPassword(db, "bad")).toBe("Enter a valid email.");
  });
  it("sets a new password", async () => {
    const { auth, db } = fakeAuth();
    expect(await setPassword(db, "short")).toMatch(/at least 8/);
    expect(await setPassword(db, "longenough")).toBeNull();
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "longenough" });
  });
});

it("signOut signs out", async () => {
  const { auth, db } = fakeAuth();
  await signOut(db);
  expect(auth.signOut).toHaveBeenCalledOnce();
});
