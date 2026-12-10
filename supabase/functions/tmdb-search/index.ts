// Movie search for "Suggest a movie" (web/src/components/SuggestSheet.tsx). Keeps the TMDB key on the server:
// set it with `supabase secrets set TMDB_API_KEY=...` (a v3 API key or a v4 read access token both work).
// Called through supabase.functions.invoke, so only users with a session (the JWT check) can use it.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const key = Deno.env.get("TMDB_API_KEY");
  if (!key) return json({ error: "TMDB_API_KEY not set" }, 500);
  let query = "";
  try {
    query = String((await req.json())?.query ?? "").trim().slice(0, 100);
  } catch {
    return json({ error: "bad request" }, 400);
  }
  if (!query) return json({ results: [] });

  // v4 read access tokens are long JWTs (sent as a bearer token); v3 keys go in the query string
  const bearer = key.length > 40;
  const url = new URL("https://api.themoviedb.org/3/search/movie");
  url.searchParams.set("query", query);
  url.searchParams.set("include_adult", "false");
  if (!bearer) url.searchParams.set("api_key", key);
  const r = await fetch(url, bearer ? { headers: { Authorization: `Bearer ${key}` } } : undefined);
  if (!r.ok) return json({ error: `TMDB ${r.status}` }, 502);
  const data = await r.json();
  const results = (data.results ?? []).slice(0, 8).map((m: Record<string, unknown>) => ({
    id: String(m.id),
    title: m.title,
    year: typeof m.release_date === "string" && m.release_date ? Number(m.release_date.slice(0, 4)) : null,
    artwork: m.poster_path ? `https://image.tmdb.org/t/p/w92${m.poster_path}` : null,
  }));
  return json({ results });
});
