// Blurb prompts and output checks, ported from scripts/blurbs.py and scripts/movie_blurbs.py (keep in sync).

export const MAX_WORDS = 60;

export const ALBUM_PROMPT = `You are writing the daily note for a music app that recommends one album a day.
The reader is about to listen and wants to understand what they're hearing and why it matters.

Album: "{title}" by {performer} ({year})

About the album (Wikipedia; may be empty):
"""
{context}
"""

About the artist (Wikipedia; may be empty):
"""
{artist_context}
"""

Write ONE paragraph of exactly three sentences, 40-55 words total (hard limit: 55):
1. Where this album sits in the artist's story (debut, breakthrough, comeback, reinvention...) and why
   it matters to them — compressed into one dense sentence, no scene-setting.
2. What it did to their sound: the concrete change (producer, lineup, genre, approach) and why it
   defines or departs from what they're known for.
3. Start with "Listen for" and name one specific song plus the sound or detail to notice in it.
Rules:
- Every sentence must carry a fact or a specific observation. No filler and no stacks of adjectives
  ("raw", "swaggering", "timeless", "masterpiece", "unforgettable", "iconic" and similar add nothing).
- Use names: songs, producers, band members, places, years.
- Only state facts supported by the text above or that you are highly confident about. Never invent
  quotes, dates, or numbers. If the background is thin, be briefer rather than vague.
- Let the tone fit the album (quiet and serious for a sad record, lively for a fun one), but keep it
  informative, like a knowledgeable friend, not an advert.
- Don't mention chart positions, rankings, sales, or this app. Don't start with the album title.
  Don't end with a call to action.
- Plain text only: no markdown, no emojis, no surrounding quotation marks.
`;

export const MOVIE_PROMPT = `You are writing the weekend note for an app that recommends one movie each Saturday and Sunday.
The reader is about to watch it and wants to know why it matters, without spoilers.

Movie: {title} ({year}), directed by {director}

About the movie (Wikipedia; may be empty):
"""
{context}
"""

Synopsis (TMDB; may be empty): {overview}

Write ONE paragraph of exactly three sentences, 40-55 words total (hard limit: 55):
1. Where this movie sits in its director's or its stars' story, or in its genre, and why it matters, compressed
   into one dense sentence, no scene-setting.
2. What it does that stands out: a concrete choice (a performance, the way it was shot, the score, the structure)
   and why it defines or departs from what came before.
3. Start with "Watch for" and name one specific scene, performance or detail to notice, without revealing the plot.
Rules:
- No spoilers: nothing about twists, deaths or the ending.
- Every sentence must carry a fact or a specific observation. No filler and no stacks of adjectives
  ("gripping", "masterpiece", "unforgettable", "iconic", "timeless" and similar add nothing).
- Use names: actors, characters, the director, the composer, places, years.
- Only state facts supported by the text above or that you are highly confident about. Never invent quotes,
  dates, or numbers. If the background is thin, be briefer rather than vague.
- Don't mention box office, rankings, awards counts, or this app. Don't start with the movie's title.
  Don't end with a call to action.
- Plain text only: no markdown, no emojis, no surrounding quotation marks.
`;

export const fill = (t: string, v: Record<string, string | number>) =>
  t.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

/** blurbs.usable: enough words, ends a sentence, no drafting notes. */
export function usable(blurb: string): boolean {
  const n = blurb.split(/\s+/).filter(Boolean).length;
  if (n < 25 || n > MAX_WORDS || !/[.!?]["')”]?$/.test(blurb)) return false;
  return !/\b(draft \d|word count|target:|tightening|revised version)\b/i.test(blurb);
}

/** blurbs.clean: strip markdown and quotes, one line, trim to MAX_WORDS keeping the closing sentence. */
export function clean(text: string): string {
  let t = text.replace(/[*_#`]/g, "").trim().replace(/^"+|"+$/g, "").trim();
  t = t.replace(/\s*\n+\s*/g, " ");
  const sentences = t.split(/(?<=[.!?])\s+/);
  const words = () => sentences.join(" ").split(/\s+/).filter(Boolean).length;
  while (sentences.length > 2 && words() > MAX_WORDS) sentences.splice(sentences.length - 2, 1);
  return sentences.join(" ");
}

/** blurbs._norm: ASCII-folded lowercase words. */
export const wikiNorm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\x00-\x7f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const compact = (s: string) => wikiNorm(s).replace(/ /g, "");

/** blurbs._is_artist_article */
export function isArtistArticle(text: string): boolean {
  const first = text.slice(0, 400).split(/(?<=[a-z]{2}\.)\s/)[0].toLowerCase();
  const who = first.search(/\b(band|group|duo|singer|rapper|musician|songwriter)\b/);
  const what = first.search(/\b(album|soundtrack|mixtape|recording|compilation)\b/);
  return who >= 0 && (what < 0 || who < what);
}

/** blurbs._page_is_named */
export function pageIsNamed(resolved: string, title: string): boolean {
  const name = resolved.replace(/\s*\(.*\)\s*$/, "").trim();
  return name.toLowerCase() === title.toLowerCase() || (compact(name) !== "" && compact(name) === compact(title));
}

/** blurbs._is_other_article: a tour or discography page that mentions the album. */
export function isOtherArticle(resolved: string, text: string, title: string): boolean {
  const name = wikiNorm(resolved);
  if (name.includes("discography") || /\b(is|was) (a|an|the) (\w+ ){0,4}(concert )?tour\b/i.test(text.slice(0, 300)))
    return true;
  return name.split(" ").includes("tour") && !wikiNorm(title).split(" ").includes("tour");
}

/** blurbs._is_album_article */
export function isAlbumArticle(text: string, title: string, performer: string, resolved = ""): boolean {
  if (/\b(is|was) (a|the) (\w+ )?(song|single)\b/i.test(text.slice(0, 300))) return false;
  const lead = wikiNorm(text.slice(0, 400));
  const name = compact(title);
  const parts = wikiNorm(performer).split(" ");
  const lastArtistWord = performer ? compact(parts[parts.length - 1]) : "";
  return (
    !isArtistArticle(text) &&
    (pageIsNamed(resolved, title) || (!!name && compact(text.slice(0, title.length + 25)).includes(name))) &&
    ["album", "soundtrack", "cast recording", "mixtape"].some((w) => lead.includes(w)) &&
    (!lastArtistWord || compact(text.slice(0, 800)).includes(lastArtistWord))
  );
}
