import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** The project's public URL and publishable key: safe to ship in the app (Row Level Security protects the data). */
export const SUPABASE_URL = "https://yakbmarzvwjdnoncbhae.supabase.co";
export const SUPABASE_KEY = "sb_publishable_fVO18R2x4tCJI5rQ9pstag_C3V-mZHr";

let client: SupabaseClient | null = null;

/** The shared client (created on first use, so tests that don't sync never touch it). */
export function supabase(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "albumADay.auth" },
  });
  return client;
}
