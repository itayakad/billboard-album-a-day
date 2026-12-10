// Port of scripts/movie_awards.py (keep in sync): wins at the Oscars, Golden Globes, BAFTAs and the Cannes,
// Venice and Berlin top prizes, from Wikidata by IMDb id; each award once, and how many are Oscars.

export const AWARDS_QUERY = `SELECT DISTINCT ?award ?awardLabel WHERE {
  ?film wdt:P345 "%s" .
  { ?film p:P166 ?st . ?st ps:P166 ?award . }
  UNION
  { ?person p:P166 ?st . ?st ps:P166 ?award ; pq:P1686 ?film . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;

const GROUPS = ["Academy Award for", "Golden Globe Award for", "BAFTA Award for", "Palme d'Or", "Golden Lion", "Golden Bear"];

/** movie_awards.count */
export function countAwards(labels: string[]): { awards: number; oscars: number } {
  const wins = new Set(labels.filter((l) => GROUPS.some((g) => l.startsWith(g))));
  return { awards: wins.size, oscars: [...wins].filter((l) => l.startsWith("Academy Award for")).length };
}
