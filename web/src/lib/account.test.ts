import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  accountOf,
  authErrorCode,
  redirectTo,
  signInExistingGoogle,
  signInGoogle,
  deleteAccount,
  signOut,
  withoutAuthError,
} from "./account";

const err = (message: string) => ({ message });

function fakeAuth(o: { anonymous?: boolean; link?: string; oauth?: string } = {}) {
  const auth = {
    getUser: vi.fn(async () => ({ data: { user: { id: "u", is_anonymous: o.anonymous ?? true } } })),
    linkIdentity: vi.fn(async () => ({ data: {}, error: o.link ? err(o.link) : null })),
    signInWithOAuth: vi.fn(async () => ({ data: {}, error: o.oauth ? err(o.oauth) : null })),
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
  it("redirects back to the app's folder, not the site root", () => {
    expect(redirectTo("https://itayakad.github.io/billboard-album-a-day/?date=2026-12-06#x")).toBe(
      "https://itayakad.github.io/billboard-album-a-day/",
    );
    expect(redirectTo("https://itayakad.github.io/billboard-album-a-day/index.html")).toBe(
      "https://itayakad.github.io/billboard-album-a-day/",
    );
  });
  it("reads and removes Supabase's error from the return URL", () => {
    const back =
      "https://itayakad.github.io/billboard-album-a-day/?date=2026-12-06&error=server_error&error_code=identity_already_exists&error_description=x#error=server_error&error_code=identity_already_exists&sb=";
    expect(authErrorCode(back)).toBe("identity_already_exists");
    expect(authErrorCode("https://x.io/app/#error_code=other")).toBe("other");
    expect(authErrorCode("https://x.io/app/?date=2026-12-06")).toBeNull();
    expect(withoutAuthError(back)).toBe("/billboard-album-a-day/?date=2026-12-06");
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
  it("signs in directly when not anonymous", async () => {
    const { auth, db } = fakeAuth({ anonymous: false });
    expect(await signInGoogle(db)).toBeNull();
    expect(auth.linkIdentity).not.toHaveBeenCalled();
    expect(auth.signInWithOAuth).toHaveBeenCalledOnce();
  });
  it("returns other errors", async () => {
    const { auth, db } = fakeAuth({ link: "Manual linking is disabled" });
    expect(await signInGoogle(db)).toBe("Manual linking is disabled");
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });
});

it("signs in to the Google account's existing user", async () => {
  const { auth, db } = fakeAuth();
  expect(await signInExistingGoogle(db)).toBeNull();
  expect(auth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: "google" }));
  expect(auth.linkIdentity).not.toHaveBeenCalled();
});

it("signOut signs out", async () => {
  const { auth, db } = fakeAuth();
  await signOut(db);
  expect(auth.signOut).toHaveBeenCalledOnce();
});

it("deleteAccount deletes the user's account, then signs out", async () => {
  const { auth, db } = fakeAuth();
  const rpc = vi.fn(async () => ({ data: null, error: null }));
  Object.assign(db, { rpc });
  expect(await deleteAccount(db)).toBeNull();
  expect(rpc).toHaveBeenCalledWith("delete_my_account");
  expect(auth.signOut).toHaveBeenCalledOnce();
});

it("deleteAccount reports a failure and stays signed in", async () => {
  const { auth, db } = fakeAuth();
  Object.assign(db, { rpc: vi.fn(async () => ({ data: null, error: { message: "nope" } })) });
  expect(await deleteAccount(db)).toBe("nope");
  expect(auth.signOut).not.toHaveBeenCalled();
});
