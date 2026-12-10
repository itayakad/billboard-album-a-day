-- "Can't find your album/movie? Suggest one" (bottom of All Albums / All Movies). Signed-in (Google) users
-- only; each user sees only their own. Reviewed by hand (status), e.g. in the Supabase table editor.

create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('album', 'movie')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  -- the artist (albums) or the year/director (movies), as typed
  creator text check (char_length(creator) <= 200),
  note text check (char_length(note) <= 500),
  -- picked from search: the iTunes collection id or TMDB movie id, its year and artwork (null if typed in)
  source_id text check (char_length(source_id) <= 40),
  year smallint,
  artwork text check (char_length(artwork) <= 500),
  status text not null default 'new' check (status in ('new', 'added', 'declined')),
  created_at timestamptz not null default now()
);
create index suggestions_user_idx on public.suggestions (user_id);
create index suggestions_status_idx on public.suggestions (status, created_at);

alter table public.suggestions enable row level security;

-- Anonymous (guest) sessions can't suggest; new suggestions always start as 'new'.
create policy "suggest as a signed-in user" on public.suggestions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'new'
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );
create policy "read own suggestions" on public.suggestions for select to authenticated
  using (user_id = (select auth.uid()));

-- No more than 10 suggestions an hour per user.
create function public.suggestions_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.suggestions s
      where s.user_id = new.user_id and s.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'slow down';
  end if;
  return new;
end $$;
create trigger suggestions_check before insert on public.suggestions
  for each row execute function public.suggestions_check();
revoke all on function public.suggestions_check() from public, anon, authenticated;
