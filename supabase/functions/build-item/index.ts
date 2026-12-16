// Builds an album or movie page on demand for "Suggest an album/movie" (web/src/components/SuggestSheet.tsx),
// the same fields the data scripts write: iTunes + Deezer (albums) or TMDB (movies) for media, the Billboard
// history and ranking tables (chart_weeks, album_rankings, movie_rankings) for rank, chart run and stats,
// Wikipedia + Gemini for the blurb. A movie's weekend box office run comes from movie_weeks, as an album's
// chart run comes from chart_weeks. Saved in community_items, so each item is built once.
// POST { kind: "album" | "movie", sourceId } → { item }. Google-signed-in users only; 10 new pages a day each.
// Admin mode (header x-load-token, checked like load-data): builds and returns the item without saving it or
// counting toward a limit; scripts/fill_movie_media.py uses it to fill media for new list movies.
// Secrets: GEMINI_API_KEY, TMDB_API_KEY (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are built in).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import jpeg from "npm:jpeg-js@0.4.4";
import { AWARDS_QUERY, countAwards } from "../_shared/awards.ts";
import { movieRun, type MovieWeek } from "../_shared/boxoffice.ts";
import { palette, pickColors, sample } from "../_shared/colors.ts";
import { albumId, chartRun, chartStats, titleVariants, type Week } from "../_shared/chart.ts";
import { ALBUM_PROMPT, MOVIE_PROMPT, clean, fill, isAlbumArticle, isOtherArticle, usable, wikiNorm } from "../_shared/blurb.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const PER_DAY = 10;
const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest", "gemini-3.5-flash"];
const UA = { "User-Agent": "Heatwave/1.0 (https://github.com/itayakad/billboard-album-a-day)" };

async function getJson(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
}

// ---------- Wikipedia ----------

async function wikiExtract(page: string, chars = 6000): Promise<[string, string]> {
  const q = new URLSearchParams({
    action: "query",
    prop: "extracts",
    explaintext: "1",
    exsectionformat: "plain",
    exchars: String(chars),
    titles: page,
    format: "json",
    redirects: "1",
  });
  const d = await getJson(`https://en.wikipedia.org/w/api.php?${q}`, { headers: UA });
  const pages = d?.query?.pages ?? {};
  const p = Object.values(pages)[0] as { extract?: string; title?: string } | undefined;
  return p ? [p.extract ?? "", p.title ?? page] : ["", page];
}

async function wikiSearch(q: string, n = 6): Promise<string[]> {
  const p = new URLSearchParams({ action: "query", list: "search", srsearch: q, srlimit: String(n), format: "json" });
  const d = await getJson(`https://en.wikipedia.org/w/api.php?${p}`, { headers: UA });
  return (d?.query?.search ?? []).map((h: { title: string }) => h.title);
}

const wikiUrl = (t: string) => "https://en.wikipedia.org/wiki/" + encodeURIComponent(t.replace(/ /g, "_"));

/** blurbs.wikipedia_context: the album's own article (text, url). */
async function albumContext(title: string, performer: string, year?: string): Promise<[string, string | null]> {
  const base = title.replace(/\s*[([].*?[)\]]\s*$/, "").trim() || title;
  const cands = [`${base} (${performer} album)`, `${base} (album)`, base];
  if (year) cands.splice(1, 0, `${base} (${year} album)`);
  const c = wikiNorm(base).replace(/ /g, "");
  const hits = await wikiSearch(`${base} ${performer} album`);
  cands.push(...hits.sort((a, b) => Number(!wikiNorm(a).replace(/ /g, "").includes(c)) - Number(!wikiNorm(b).replace(/ /g, "").includes(c))));
  const seen = new Set<string>();
  let first: [string, string] | null = null;
  for (const page of cands) {
    if (seen.has(page)) continue;
    seen.add(page);
    const [text, resolved] = await wikiExtract(page);
    if (!text || resolved.includes("(disambiguation)") || /may (also )?refer to/.test(text.slice(0, 400))) continue;
    if (isOtherArticle(resolved, text, base) || !isAlbumArticle(text, base, performer, resolved)) continue;
    const hit: [string, string] = [text.replace(/\n{2,}/g, "\n").trim(), wikiUrl(resolved)];
    if (!year || text.slice(0, 1500).includes(year)) return hit;
    first ??= hit;
  }
  return first ?? ["", null];
}

async function artistContext(performer: string): Promise<string> {
  if (!performer || /soundtrack|various artists|cast/i.test(performer)) return "";
  for (const page of [`${performer} (band)`, performer]) {
    try {
      const [text] = await wikiExtract(page);
      const lead = wikiNorm(text.slice(0, 500));
      if (["band", "singer", "rapper", "musician", "songwriter", "group", "duo", "artist", "composer"].some((w) => lead.includes(w)))
        return text.slice(0, 3000).replace(/\n{2,}/g, "\n").trim();
    } catch {
      /* next */
    }
  }
  return "";
}

/** movie_blurbs: the film's article, checked to be a film from that year. */
async function movieContext(title: string, year: number): Promise<[string, string | null]> {
  const cands = [`${title} (${year} film)`, `${title} (film)`, title, ...(await wikiSearch(`${title} ${year} film`, 4))];
  const seen = new Set<string>();
  for (const page of cands) {
    if (seen.has(page)) continue;
    seen.add(page);
    const [text, resolved] = await wikiExtract(page);
    if (!text || /may (also )?refer to/.test(text.slice(0, 400))) continue;
    const lead = text.slice(0, 600).toLowerCase();
    if (/\bfilm\b|\bmovie\b/.test(lead) && (lead.includes(String(year)) || lead.includes(String(year - 1)) || lead.includes(String(year + 1))))
      return [text.replace(/\n{2,}/g, "\n").trim(), wikiUrl(resolved)];
  }
  return ["", null];
}

async function gemini(prompt: string): Promise<string | null> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return null;
  for (const model of MODELS) {
    try {
      const d = await getJson(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.9, maxOutputTokens: 8192 },
        }),
      });
      const cand = d.candidates?.[0];
      const text = (cand?.content?.parts ?? [])
        .filter((p: { thought?: boolean }) => !p.thought)
        .map((p: { text?: string }) => p.text ?? "")
        .join("")
        .trim();
      if ((cand?.finishReason ?? "STOP") !== "STOP") continue;
      const b = clean(text);
      if (usable(b)) return b;
    } catch {
      /* next model */
    }
  }
  return null;
}

// ---------- Albums ----------

/** A cover's or poster's two page colors (album_colors.py / movie_colors.py), from a small thumbnail (iTunes
 * covers are asked for at 100px; pass TMDB posters at w92); null if it can't be read. */
async function coverColors(artwork: string | null): Promise<[string, string] | null> {
  if (!artwork) return null;
  try {
    const r = await fetch(artwork.replace(/\d+x\d+bb/, "100x100bb"));
    if (!r.ok) return null;
    const img = jpeg.decode(new Uint8Array(await r.arrayBuffer()), { useTArray: true });
    return pickColors(palette(sample(img.data, img.width, img.height)));
  } catch {
    return null;
  }
}

async function deezerTopSong(title: string, artist: string): Promise<string | null> {
  try {
    const q = encodeURIComponent(`artist:"${artist}" album:"${title}"`);
    const s = await getJson(`https://api.deezer.com/search/album?q=${q}&limit=1`);
    const id = s.data?.[0]?.id;
    if (!id) return null;
    const t = await getJson(`https://api.deezer.com/album/${id}/tracks?limit=100`);
    const best = (t.data ?? []).reduce(
      (b: { rank: number; title: string } | null, x: { rank: number; title: string }) => (!b || x.rank > b.rank ? x : b),
      null,
    );
    return best?.title ?? null;
  } catch {
    return null;
  }
}

async function buildAlbum(db: SupabaseClient, sourceId: string) {
  const d = await getJson(`https://itunes.apple.com/lookup?id=${encodeURIComponent(sourceId)}&entity=song&limit=200`);
  const rows = d.results ?? [];
  const col = rows.find((r: { wrapperType: string }) => r.wrapperType === "collection");
  if (!col) throw new Error("not found on iTunes");
  const tracks = rows.filter((r: { wrapperType: string }) => r.wrapperType === "track");
  const itTitle: string = col.collectionName;
  const artist: string = col.artistName;

  // match the Billboard names (so rank, chart run, ratings and comments share the regular album id)
  const ids = await Promise.all(titleVariants(itTitle).map((t) => albumId(t, artist)));
  let { data: ranked } = await db.from("album_rankings").select("*").in("album_id", ids).order("rank").limit(1);
  if (!ranked?.length) {
    const bare = titleVariants(itTitle).at(-1)!;
    ({ data: ranked } = await db
      .from("album_rankings")
      .select("*")
      .ilike("title", bare)
      .ilike("performer", `%${artist.split(/[,&]| feat/i)[0].trim()}%`)
      .order("rank")
      .limit(1));
  }
  const r = ranked?.[0];
  const id = r?.album_id ?? (await albumId(itTitle, artist));
  const title = r?.title ?? itTitle;
  const performer = r?.performer ?? artist;

  let chart = null;
  let stats: Record<string, unknown> | null = null;
  if (r) {
    const { data: weeks } = await db.from("chart_weeks").select("week,rank").eq("album_id", id).limit(5000);
    chart = chartRun((weeks ?? []) as Week[]);
    stats = chartStats((weeks ?? []) as Week[]);
  }
  const year = String(col.releaseDate ?? "").slice(0, 4);
  const topSong = (await deezerTopSong(itTitle, artist)) ?? tracks[0]?.trackName ?? null;
  const fold = (s: string) => wikiNorm(s ?? "");
  const topTrack = tracks.find((t: { trackName: string }) => fold(t.trackName) === fold(topSong ?? ""));
  const clip = (topTrack?.previewUrl ? topTrack : tracks.find((t: { previewUrl?: string }) => t.previewUrl)) ?? null;
  const runtime = Math.round(tracks.reduce((n: number, t: { trackTimeMillis?: number }) => n + (t.trackTimeMillis ?? 0), 0) / 1000);

  const [context, source] = await albumContext(title, performer, year);
  const blurb = await gemini(
    fill(ALBUM_PROMPT, {
      title,
      performer,
      year,
      context: context.slice(0, 5000),
      artist_context: await artistContext(performer),
    }),
  );
  const q = encodeURIComponent(`${title} ${performer}`);
  const artwork = typeof col.artworkUrl100 === "string" ? col.artworkUrl100.replace("100x100", "600x600") : null;
  return {
    id,
    community: true,
    rank: r?.rank ?? null,
    rankOf: r ? await rankOf(db, "album_rankings") : undefined,
    title,
    performer,
    peak: stats?.peak ?? r?.peak ?? null,
    weeks_charted: stats?.weeks_charted ?? 0,
    weeks_top100: stats?.weeks_top100 ?? 0,
    artwork,
    colors: (await coverColors(artwork)) ?? undefined,
    appleUrl: col.collectionViewUrl ?? `https://music.apple.com/us/search?term=${q}`,
    releaseYear: year,
    genre: col.primaryGenreName ?? null,
    spotifySearchUrl: `https://open.spotify.com/search/${q}`,
    topSong: topSong ?? undefined,
    stats: { ...((stats?.stats as object) ?? {}), tracks: tracks.length || col.trackCount },
    chart: chart ?? undefined,
    runtime: runtime || null,
    preview: clip?.previewUrl ? { source: "itunes", url: clip.previewUrl, track: clip.trackName } : undefined,
    blurb: blurb ?? undefined,
    blurbSource: source,
    excluded: true, // never an album of the day
  };
}

// ---------- Movies ----------

/** Awards from Wikidata (null if it can't be reached, so the page shows "–" rather than a wrong 0). */
async function movieAwards(imdbId: string | null) {
  if (!imdbId || !/^tt\d+$/.test(imdbId)) return { awards: null, oscars: null };
  try {
    const q = new URLSearchParams({ query: AWARDS_QUERY.replace("%s", imdbId), format: "json" });
    const d = await getJson(`https://query.wikidata.org/sparql?${q}`, { headers: UA });
    return countAwards((d.results?.bindings ?? []).map((b: { awardLabel: { value: string } }) => b.awardLabel.value));
  } catch {
    return { awards: null, oscars: null };
  }
}

/** How many items a ranking table holds ("No. 912 of 8,676"). */
async function rankOf(db: SupabaseClient, table: string) {
  const { count } = await db.from(table).select("rank", { count: "exact", head: true });
  return count ?? undefined;
}

async function tmdb(path: string, params: Record<string, string> = {}) {
  const key = Deno.env.get("TMDB_API_KEY") ?? "";
  const bearer = key.length > 40;
  const u = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (!bearer) u.searchParams.set("api_key", key);
  return getJson(u.toString(), bearer ? { headers: { Authorization: `Bearer ${key}` } } : undefined);
}

/** The movie's weekend box office run from movie_weeks (loaded by scripts/sync_supabase.py), like an album's
 * from chart_weeks; null for films not on the weekend chart. */
async function movieChart(db: SupabaseClient, filmId: string | undefined) {
  if (!filmId) return null;
  const { data: weeks } = await db.from("movie_weeks").select("week,rank").eq("film_id", filmId).limit(5000);
  return movieRun((weeks ?? []) as MovieWeek[]);
}

async function buildMovie(db: SupabaseClient, sourceId: string) {
  const m = await tmdb(`/movie/${encodeURIComponent(sourceId)}`, {
    append_to_response: "images,credits,videos",
    include_image_language: "en,null",
  });
  const year = Number(String(m.release_date ?? "").slice(0, 4)) || 0;
  const { data: ranked } = m.imdb_id
    ? await db.from("movie_rankings").select("*").eq("imdb_id", m.imdb_id).limit(1)
    : { data: null };
  const r = ranked?.[0];
  const director = (m.credits?.crew ?? []).find((c: { job: string }) => c.job === "Director")?.name ?? null;
  const backdrops = [...(m.images?.backdrops ?? [])]
    .filter((b: { iso_639_1: string | null }) => !b.iso_639_1)
    .sort((a: { vote_count: number }, b: { vote_count: number }) => b.vote_count - a.vote_count);
  const vids = (m.videos?.results ?? []).filter((v: { site: string }) => v.site === "YouTube");
  const trailer =
    vids.find((v: { type: string; official: boolean }) => v.type === "Trailer" && v.official) ??
    vids.find((v: { type: string }) => v.type === "Trailer") ??
    vids.find((v: { type: string }) => v.type === "Teaser");
  const [context, source] = await movieContext(m.title, year);
  const [{ awards, oscars }, chart] = await Promise.all([movieAwards(m.imdb_id ?? null), movieChart(db, r?.film_id)]);
  const blurb = await gemini(
    fill(MOVIE_PROMPT, {
      title: m.title,
      year,
      director: director ?? "unknown",
      context: context.slice(0, 5000),
      overview: m.overview ?? "",
    }),
  );
  return {
    id: r?.film_id ?? `tmdb-${m.id}`,
    community: true,
    rank: r?.rank ?? undefined,
    rankOf: r ? await rankOf(db, "movie_rankings") : undefined,
    tmdbId: m.id,
    genres: (m.genres ?? []).map((g: { name: string }) => g.name),
    overview: m.overview ?? null,
    title: m.title,
    year,
    poster: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : null,
    colors: (m.poster_path && (await coverColors(`https://image.tmdb.org/t/p/w92${m.poster_path}`))) || undefined,
    stills: backdrops.slice(0, 5).map((b: { file_path: string }) => `https://image.tmdb.org/t/p/w780${b.file_path}`),
    runtime: m.runtime || null,
    director,
    genre: m.genres?.[0]?.name ?? null,
    boxOffice: r?.boxoffice_adj ?? null,
    critic: r?.critic ?? null,
    audience: r?.audience ?? null,
    awards,
    oscars,
    blurb: blurb ?? undefined,
    blurbSource: source,
    trailer: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
    chart: chart ?? undefined, // weekend box office run for the chart panel (movie_weeks, _shared/boxoffice.ts)
    excluded: true, // never a movie of the day
  };
}

// ---------- Handler ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const loadToken = req.headers.get("x-load-token");
  if (loadToken) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(loadToken));
    const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const { data: ok } = await db.from("load_tokens").select("hash").eq("hash", hash).maybeSingle();
    if (!ok) return json({ error: "forbidden" }, 403);
    try {
      const { kind, sourceId } = await req.json();
      if ((kind !== "album" && kind !== "movie") || !/^\d{1,12}$/.test(String(sourceId)))
        return json({ error: "bad request" }, 400);
      const item = kind === "album" ? await buildAlbum(db, String(sourceId)) : await buildMovie(db, String(sourceId));
      return json({ item });
    } catch (e) {
      return json({ error: String((e as Error).message ?? e) }, 502);
    }
  }
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: auth } = await db.auth.getUser(jwt);
  const user = auth?.user;
  if (!user || user.is_anonymous) return json({ error: "sign in" }, 401);

  let kind: string, sourceId: string;
  try {
    ({ kind, sourceId } = await req.json());
  } catch {
    return json({ error: "bad request" }, 400);
  }
  if ((kind !== "album" && kind !== "movie") || !/^\d{1,12}$/.test(String(sourceId))) return json({ error: "bad request" }, 400);
  sourceId = String(sourceId);

  const existing = await db.from("community_items").select("data").eq("kind", kind).eq("source_id", sourceId).maybeSingle();
  if (existing.data) return json({ item: existing.data.data });

  const since = new Date(Date.now() - 86400000).toISOString();
  const { count } = await db
    .from("community_items")
    .select("id", { count: "exact", head: true })
    .eq("created_by", user.id)
    .gte("created_at", since);
  if ((count ?? 0) >= PER_DAY) return json({ error: "limit" }, 429);

  try {
    const item = kind === "album" ? await buildAlbum(db, sourceId) : await buildMovie(db, sourceId);
    // already built under the same id (e.g. another edition of the same album): return that one
    const same = await db.from("community_items").select("data").eq("id", item.id).maybeSingle();
    if (same.data) return json({ item: same.data.data });
    const { error } = await db
      .from("community_items")
      .insert({ id: item.id, kind, source_id: sourceId, data: item, created_by: user.id });
    if (error) throw error;
    return json({ item });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 502);
  }
});
