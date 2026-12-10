// Album search for "Suggest an album" (web/src/components/SuggestSheet.tsx). iTunes answers iPhone browsers with
// a redirect to the Music app (musics://) instead of results, so the app searches through here.
// POST { query } → { results: [{ id, title, creator, year, artwork }] }. Needs a session (the JWT check).

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let query = "";
  try {
    query = String((await req.json())?.query ?? "").trim().slice(0, 100);
  } catch {
    return json({ error: "bad request" }, 400);
  }
  if (!query) return json({ results: [] });
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "album");
  url.searchParams.set("limit", "8");
  url.searchParams.set("term", query);
  const r = await fetch(url);
  if (!r.ok) return json({ error: `iTunes ${r.status}` }, 502);
  const data = await r.json();
  const results = (data.results ?? [])
    .filter((x: Record<string, unknown>) => x.collectionId && x.collectionName)
    .map((x: Record<string, unknown>) => ({
      id: String(x.collectionId),
      title: String(x.collectionName),
      creator: x.artistName ? String(x.artistName) : undefined,
      year: typeof x.releaseDate === "string" ? Number(x.releaseDate.slice(0, 4)) || null : null,
      artwork: typeof x.artworkUrl100 === "string" ? x.artworkUrl100 : null,
    }));
  return json({ results });
});
