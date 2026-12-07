import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Real accounts on top of the anonymous one sync.ts creates. Local data always stays in localStorage, so
 * whichever account ends up signed in, the next sync.start() merges this device's data into it.
 *  - Google: linked to the anonymous account (the data already in the database gains a login). If that
 *    Google account already has an account, we sign in to it instead.
 *  - Email + password: signUp() makes a new account (Supabase emails a confirmation link that signs you in);
 *    signIn() signs in. Both replace the anonymous session; the app reloads and syncs local data into it.
 *  - Forgot password: resetPasswordForEmail() emails a link; it returns with #...type=recovery, and the
 *    app asks for a new password (setPassword()).
 * Every action returns a message to show, or null on success.
 */

export interface Account {
  anonymous: boolean;
  email: string | null;
}

export const accountOf = (u: User | null | undefined): Account | null =>
  u ? { anonymous: !!u.is_anonymous, email: u.email || null } : null;

/** Where Google and email links send the user back to: the app's own address, without query or hash. */
export const redirectTo = () => window.location.origin + import.meta.env.BASE_URL;

/** True when the page was opened from a password-reset email. Read it before supabase-js clears the hash. */
export const isRecoveryLink = (hash: string) => /(^|[#&])type=recovery(&|$)/.test(hash);

export const MIN_PASSWORD = 8;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const taken = (msg: string) => /already|exists|registered|in use/i.test(msg);

/** Supabase's wording, made friendlier for the common cases. */
export function friendly(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return "Wrong email or password.";
  if (/email not confirmed/i.test(msg)) return "Confirm your email first: check your inbox for the link.";
  if (/already registered|already been registered|already exists/i.test(msg))
    return "There's already an account with this email. Sign in instead.";
  if (/rate limit|too many/i.test(msg)) return "Too many tries. Wait a minute and try again.";
  return msg;
}

export function checkForm(email: string, password: string | null): string | null {
  if (!EMAIL.test(email.trim())) return "Enter a valid email.";
  if (password !== null && password.length < MIN_PASSWORD)
    return `Password must be at least ${MIN_PASSWORD} characters.`;
  return null;
}

export async function signInGoogle(db: SupabaseClient): Promise<string | null> {
  const { data } = await db.auth.getUser();
  if (data.user?.is_anonymous) {
    const { error } = await db.auth.linkIdentity({ provider: "google", options: { redirectTo: redirectTo() } });
    if (!error) return null;
    if (!taken(error.message)) return friendly(error.message);
  }
  const { error } = await db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
  return error ? friendly(error.message) : null;
}

export async function signIn(db: SupabaseClient, email: string, password: string): Promise<string | null> {
  const bad = checkForm(email, password);
  if (bad) return bad;
  const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
  return error ? friendly(error.message) : null;
}

/** Creates an account. Returns null if signed in right away, otherwise the message to show. */
export async function signUp(db: SupabaseClient, email: string, password: string): Promise<string | null> {
  const bad = checkForm(email, password);
  if (bad) return bad;
  email = email.trim();
  const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
  if (error) return friendly(error.message);
  if (data.session) return null;
  // Supabase hides whether the email is taken: an existing address comes back with no identities
  if (data.user && data.user.identities?.length === 0) return friendly("already registered");
  return `Almost done: we sent a link to ${email}. Open it to confirm your account.`;
}

export async function forgotPassword(db: SupabaseClient, email: string): Promise<string> {
  const bad = checkForm(email, null);
  if (bad) return bad;
  const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo() });
  return error ? friendly(error.message) : `If there's an account for ${email.trim()}, we sent a reset link.`;
}

export async function setPassword(db: SupabaseClient, password: string): Promise<string | null> {
  if (password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  const { error } = await db.auth.updateUser({ password });
  return error ? friendly(error.message) : null;
}

/** Signs out. This device keeps its local data; on reload it starts a fresh anonymous backup. */
export async function signOut(db: SupabaseClient): Promise<void> {
  await db.auth.signOut();
}
