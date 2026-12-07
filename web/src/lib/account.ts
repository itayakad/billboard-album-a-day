import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Google sign-in on top of the anonymous account sync.ts creates. Local data always stays in localStorage,
 * so whichever account ends up signed in, the next sync.start() merges this device's data into it.
 *  - First time: Google is linked to the anonymous account (the data already in the database gains a login).
 *  - If that Google account already has an account (signed up on another device), linking fails: either right
 *    away (we sign in instead) or after the Google page, with ?error_code=identity_already_exists in the
 *    return URL, which App handles with signInExistingGoogle().
 * Google returns to redirectTo(); supabase-js picks the session up from the URL when the client starts.
 */

export interface Account {
  anonymous: boolean;
  email: string | null;
}

export const accountOf = (u: User | null | undefined): Account | null =>
  u ? { anonymous: !!u.is_anonymous, email: u.email || null } : null;

/**
 * Where Google sends the user back to: the app's own folder, without query or hash
 * (e.g. https://itayakad.github.io/billboard-album-a-day/). BASE_URL is "./", so build it from the page URL.
 */
export const redirectTo = (href: string = window.location.href) => new URL(".", href).href;

/**
 * Supabase reports a failed Google link by sending the user back with ?error_code=... (and the same in the
 * hash). Returns that code, or null.
 */
export function authErrorCode(href: string = window.location.href): string | null {
  const u = new URL(href);
  return u.searchParams.get("error_code") ?? new URLSearchParams(u.hash.replace(/^#/, "")).get("error_code") ?? null;
}

/** The page URL with Supabase's error parameters removed (keeps ?date=...). */
export function withoutAuthError(href: string = window.location.href): string {
  const u = new URL(href);
  for (const k of ["error", "error_code", "error_description", "sb"]) u.searchParams.delete(k);
  if (/error_code=/.test(u.hash)) u.hash = "";
  return u.pathname + u.search + u.hash;
}

/**
 * That Google account already belongs to another user (signed up on another device or before the app was
 * re-added): sign in to that account. This device's local data merges into it on the next launch.
 */
export async function signInExistingGoogle(db: SupabaseClient): Promise<string | null> {
  const { error } = await db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
  return error ? error.message : null;
}

const taken = (msg: string) => /already|exists|registered|in use/i.test(msg);

export async function signInGoogle(db: SupabaseClient): Promise<string | null> {
  const { data } = await db.auth.getUser();
  if (data.user?.is_anonymous) {
    const { error } = await db.auth.linkIdentity({ provider: "google", options: { redirectTo: redirectTo() } });
    if (!error) return null;
    if (!taken(error.message)) return error.message;
  }
  const { error } = await db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
  return error ? error.message : null;
}

/** Signs out. This device keeps its local data; on reload it starts a fresh anonymous backup. */
export async function signOut(db: SupabaseClient): Promise<void> {
  await db.auth.signOut();
}

/**
 * Deletes the signed-in (or anonymous) account and everything stored with it: the delete_my_account()
 * database function removes the user, and their profile, days and ratings rows go with it. Then signs out.
 */
export async function deleteAccount(db: SupabaseClient): Promise<string | null> {
  const { error } = await db.rpc("delete_my_account");
  if (error) return error.message;
  await db.auth.signOut();
  return null;
}
