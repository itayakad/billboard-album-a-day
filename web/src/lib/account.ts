import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Google sign-in on top of the anonymous account sync.ts creates. Local data always stays in localStorage,
 * so whichever account ends up signed in, the next sync.start() merges this device's data into it.
 *  - First time: Google is linked to the anonymous account (the data already in the database gains a login).
 *  - If that Google account already has an account (signed up on another device), we sign in to it instead.
 * Google returns to redirectTo(); supabase-js picks the session up from the URL when the client starts.
 */

export interface Account {
  anonymous: boolean;
  email: string | null;
}

export const accountOf = (u: User | null | undefined): Account | null =>
  u ? { anonymous: !!u.is_anonymous, email: u.email || null } : null;

/** Where Google sends the user back to: the app's own address, without query or hash. */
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

/** Signs out. This device keeps its local data; on reload it starts a fresh anonymous backup. */
export async function signOut(db: SupabaseClient): Promise<void> {
  await db.auth.signOut();
}
