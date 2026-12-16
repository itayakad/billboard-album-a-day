// Loads reference data (chart_weeks, album_rankings, movie_rankings, movie_weeks) for scripts/sync_supabase.py.
// POST { table, rows, replace? } with header x-load-token: LOAD_TOKEN. The token is checked against its SHA-256
// in public.load_tokens (no policies: only the service role can read it). With replace, the table is emptied
// first (send it on the first chunk only). Writes with the service role.
import { createClient } from "npm:@supabase/supabase-js@2";

const TABLES: Record<string, string> = {
  chart_weeks: "album_id,week",
  album_rankings: "album_id",
  movie_rankings: "film_id",
  movie_weeks: "film_id,week",
};

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = req.headers.get("x-load-token") ?? "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const { data: ok } = await db.from("load_tokens").select("hash").eq("hash", hash).maybeSingle();
  if (!token || !ok) return new Response("forbidden", { status: 403 });
  const { table, rows, replace } = await req.json();
  const conflict = TABLES[table];
  if (!conflict || !Array.isArray(rows)) return new Response("bad request", { status: 400 });
  if (replace) {
    const key = conflict.split(",")[0];
    const { error } = await db.from(table).delete().not(key, "is", null);
    if (error) return new Response(error.message, { status: 500 });
  }
  for (let i = 0; i < rows.length; i += 5000) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + 5000), { onConflict: conflict });
    if (error) return new Response(error.message, { status: 500 });
  }
  return Response.json({ table, loaded: rows.length });
});
