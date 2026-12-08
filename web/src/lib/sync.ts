import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { AppState, DayEntry } from "../types";

/**
 * Keeps the user's data in Supabase as well as localStorage. localStorage stays the source the app reads
 * (instant, works offline); this mirrors it to the database in the background:
 *  - start(): sign in (anonymously the first time), pull what the database has, merge it with local data
 *    (local wins where both have a day; the database fills in what's missing, e.g. on a new device), and
 *    push everything once so existing local data is uploaded.
 *  - push(prev, next): upsert only the rows that changed.
 * Failures (offline, paused project) are swallowed: the next push retries everything that changed since
 * the last successful one.
 */

export interface ProfileRow {
  id: string;
  provider: string | null;
  unit: string | null;
  backdrop: string | null;
  calendar_covers: boolean;
  rushmore: (string | null)[] | null;
}
export interface DayRow {
  user_id: string;
  date: string;
  album_id: string;
  heat: number | null;
  review: string | null;
  game: unknown;
  shuffle: unknown;
  late: boolean;
}
export interface RatingRow {
  user_id: string;
  album_id: string;
  heat: number;
  review: string | null;
  rated_on: string;
}

export const profileRow = (s: AppState, id: string): ProfileRow => ({
  id,
  provider: s.provider ?? null,
  unit: s.unit ?? null,
  backdrop: s.backdrop ?? null,
  calendar_covers: !!s.calendarCovers,
  rushmore: s.rushmore ?? null,
});

export const dayRow = (date: string, e: DayEntry, user_id: string): DayRow => ({
  user_id,
  date,
  album_id: e.albumId,
  heat: e.heat ?? null,
  review: e.review ?? null,
  game: e.game ?? null,
  shuffle: e.shuffle ?? null,
  late: !!e.late,
});

export const ratingRows = (s: AppState, user_id: string): RatingRow[] =>
  Object.entries(s.albumRatings ?? {}).map(([album_id, r]) => ({
    user_id,
    album_id,
    heat: r.heat,
    review: r.review ?? null,
    rated_on: r.date,
  }));

const dayFromRow = (r: DayRow): DayEntry => {
  const e: DayEntry = { albumId: r.album_id };
  if (r.heat != null) e.heat = r.heat;
  if (r.review) e.review = r.review;
  if (r.game) e.game = r.game as DayEntry["game"];
  if (r.shuffle) e.shuffle = r.shuffle as DayEntry["shuffle"];
  if (r.late) e.late = true;
  return e;
};

/** Local data plus whatever the database has that this device doesn't (local wins on overlap). */
export function merge(
  local: AppState,
  remote: { profile: ProfileRow | null; days: DayRow[]; ratings: RatingRow[] },
): AppState {
  const days = { ...Object.fromEntries(remote.days.map((r) => [r.date, dayFromRow(r)])), ...local.days };
  const remoteRatings = Object.fromEntries(
    remote.ratings.map((r) => [r.album_id, { heat: r.heat, review: r.review ?? undefined, date: r.rated_on }]),
  );
  const albumRatings = { ...remoteRatings, ...local.albumRatings };
  const p = remote.profile;
  return {
    ...local,
    days,
    albumRatings: Object.keys(albumRatings).length ? albumRatings : local.albumRatings,
    provider: local.provider ?? (p?.provider as AppState["provider"]) ?? undefined,
    unit: local.unit ?? (p?.unit as AppState["unit"]) ?? undefined,
    backdrop: local.backdrop ?? (p?.backdrop as AppState["backdrop"]) ?? undefined,
    calendarCovers: local.calendarCovers ?? p?.calendar_covers ?? undefined,
    rushmore: local.rushmore ?? p?.rushmore ?? undefined,
  };
}

/** What changed between two states, as rows to upsert. */
export function changes(prev: AppState, next: AppState, uid: string) {
  const days = Object.entries(next.days)
    .filter(([d, e]) => JSON.stringify(prev.days[d]) !== JSON.stringify(e))
    .map(([d, e]) => dayRow(d, e, uid));
  const ratings = ratingRows(next, uid).filter(
    (r) => JSON.stringify(prev.albumRatings?.[r.album_id]) !== JSON.stringify(next.albumRatings?.[r.album_id]),
  );
  // ratings cleared since (deleted from the database; days keep their row with heat set to null)
  const removedRatings = Object.keys(prev.albumRatings ?? {}).filter((id) => !next.albumRatings?.[id]);
  const a = profileRow(prev, uid);
  const b = profileRow(next, uid);
  const profile = JSON.stringify(a) !== JSON.stringify(b) ? b : null;
  return { profile, days, ratings, removedRatings };
}

export class Sync {
  private uid: string | null = null;
  /** The signed-in user after start() (anonymous until they sign in with Google or email). */
  user: User | null = null;
  private synced: AppState | null = null; // the last state the database is known to have

  constructor(readonly db: SupabaseClient) {}

  /** What the database had at start(), to merge into whatever the app's state is by then. */
  remote: Parameters<typeof merge>[1] | null = null;

  /** Sign in, merge with the database, upload. Returns the merged state, or null if it couldn't reach it. */
  async start(local: AppState): Promise<AppState | null> {
    try {
      const { data } = await this.db.auth.getSession();
      let user = data.session?.user ?? null;
      if (!user) {
        const { data: signed, error } = await this.db.auth.signInAnonymously();
        if (error) throw error;
        user = signed.user ?? null;
      }
      const uid = user?.id ?? null;
      if (!uid) return null;
      this.uid = uid;
      this.user = user;
      const [p, d, r] = await Promise.all([
        this.db.from("profiles").select().eq("id", uid).maybeSingle(),
        this.db.from("days").select().eq("user_id", uid),
        this.db.from("album_ratings").select().eq("user_id", uid),
      ]);
      if (p.error || d.error || r.error) throw p.error ?? d.error ?? r.error;
      this.remote = { profile: p.data, days: d.data ?? [], ratings: r.data ?? [] };
      const merged = merge(local, this.remote);
      // upload everything once (existing local data, settings)
      await this.write(merged, { version: 2, days: {} });
      return merged;
    } catch {
      return null;
    }
  }

  /** Upsert what changed since the last successful sync. */
  async push(next: AppState): Promise<boolean> {
    if (!this.uid || !this.synced) return false;
    try {
      await this.write(next, this.synced);
      return true;
    } catch {
      return false;
    }
  }

  private async write(next: AppState, prev: AppState) {
    const uid = this.uid!;
    const c = changes(prev, next, uid);
    const profile = c.profile ?? (prev.days === undefined || !this.synced ? profileRow(next, uid) : null);
    const ops = [];
    if (profile) ops.push(this.db.from("profiles").upsert(profile));
    if (c.days.length) ops.push(this.db.from("days").upsert(c.days));
    if (c.ratings.length) ops.push(this.db.from("album_ratings").upsert(c.ratings));
    if (c.removedRatings.length)
      ops.push(this.db.from("album_ratings").delete().eq("user_id", uid).in("album_id", c.removedRatings));
    const results = await Promise.all(ops);
    const err = results.find((r) => r.error)?.error;
    if (err) throw err;
    this.synced = next;
  }
}
