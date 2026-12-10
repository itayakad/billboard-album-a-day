-- Album and movie pages built on demand by the build-item Edge Function when a signed-in user picks something
-- that isn't in the app (Suggest an album/movie). `data` has the same shape as an entry in collection.json or
-- movies.json, plus community: true. Everyone can read them (except hidden ones); only the function writes.
-- To take one down: update community_items set hidden = true where id = '...';

create table public.community_items (
  id text primary key,
  kind text not null check (kind in ('album', 'movie')),
  -- iTunes collection id or TMDB movie id
  source_id text not null,
  data jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  hidden boolean not null default false,
  unique (kind, source_id)
);
create index community_items_created_idx on public.community_items (created_by, created_at);

alter table public.community_items enable row level security;
create policy "read visible pages" on public.community_items for select to anon, authenticated
  using (not hidden);
-- who built a page stays private
revoke select on public.community_items from anon, authenticated;
grant select (id, kind, source_id, data, created_at, hidden) on public.community_items to anon, authenticated;
