import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Real sign-in on top of the anonymous account sync.ts creates.
 *  - On a device whose anonymous account has no login yet, Google / email are *linked* to it, so the
 *    data already in the database simply gains a login.
 *  - If that Google account or email already belongs to another account (signed up on another device),
 *    we sign in to that account instead. On the next launch sync.ts merges this device's local data into it.
 * Both Google and the email link leave the app and come back to redirectTo(); supabase-js picks the session
 * up from the URL when the client starts.
 */

export interface Account {
  anonymous: boolean;
  email: string | null;
}

export const accountOf = (u: User | null | undefined): Account | null =>
  u ? { anonymous: !!u.is_anonymous, email: u.email || null } : null;

/** Where Google and the email link send the user back to: the app's own address, without query or hash. */
export const redirectTo = () => window.location.origin + import.meta.env.BASE_URL;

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

/** Sends a sign-in link. Returns the message to show. */
export async function signInEmail(db: SupabaseClient, email: string): Promise<string> {
  email = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email.";
  const { data } = await db.auth.getUser();
  if (data.user?.is_anonymous) {
    const { error } = await db.auth.updateUser({ email }, { emailRedirectTo: redirectTo() });
    if (!error) return `Check ${email} for a link to confirm.`;
    if (!taken(error.message)) return error.message;
  }
  const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
  return error ? error.message : `Check ${email} for a sign-in link.`;
}

/** Signs out. This device keeps its local data; on reload it starts a fresh anonymous backup. */
export async function signOut(db: SupabaseClient): Promise<void> {
  await db.auth.signOut();
}
