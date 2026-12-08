-- Per-album comments, Sleeper-style: one flat thread per album, replies quote the comment they answer,
-- emoji reactions, soft delete of your own comments, reports (hidden for everyone at 3 reports).
-- Clients read only through album_comments() / comment_counts(), which add each author's handle (part of the
-- email before the @ when signed in with Google, else a stable random "listener-1234") and their heat.

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  album_id text not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  reply_to uuid references public.comments (id) on delete set null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index comments_album_idx on public.comments (album_id, created_at);
create index comments_user_idx on public.comments (user_id);
create index comments_reply_idx on public.comments (reply_to);

create table public.comment_reactions (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '🔥', '😮', '😢')),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id, emoji)
);
create index comment_reactions_user_idx on public.comment_reactions (user_id);

create table public.comment_reports (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index comment_reports_user_idx on public.comment_reports (user_id);

alter table public.comments enable row level security;
alter table public.comment_reactions enable row level security;
alter table public.comment_reports enable row level security;

-- Writes go straight to the tables (own rows only); reads go through the functions below.
create policy "post own comments" on public.comments for insert to authenticated
  with check (user_id = (select auth.uid()) and deleted_at is null);
create policy "read own comments" on public.comments for select to authenticated
  using (user_id = (select auth.uid()));
create policy "react as yourself" on public.comment_reactions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "remove own reactions" on public.comment_reactions for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "read own reactions" on public.comment_reactions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "report as yourself" on public.comment_reports for insert to authenticated
  with check (user_id = (select auth.uid()));

-- A reply must answer a comment on the same album; no more than 10 comments a minute per user.
create function public.comments_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reply_to is not null and not exists (
    select 1 from public.comments c where c.id = new.reply_to and c.album_id = new.album_id
  ) then
    raise exception 'reply_to must be a comment on the same album';
  end if;
  if (select count(*) from public.comments c
      where c.user_id = new.user_id and c.created_at > now() - interval '1 minute') >= 10 then
    raise exception 'slow down';
  end if;
  return new;
end $$;
create trigger comments_check before insert on public.comments
  for each row execute function public.comments_check();

-- How a user appears on comments.
create function public.comment_handle(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    nullif(split_part(u.email, '@', 1), ''),
    'listener-' || lpad(((('x' || substr(md5(u.id::text), 1, 6))::bit(24)::int) % 10000)::text, 4, '0')
  )
  from auth.users u where u.id = uid
$$;

-- A user's heat for an album: their All Albums rating, else their latest rated day of it.
create function public.comment_heat(uid uuid, album text) returns smallint
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.heat from public.album_ratings r where r.user_id = uid and r.album_id = album),
    (select d.heat from public.days d where d.user_id = uid and d.album_id = album and d.heat is not null
     order by d.date desc limit 1)
  )
$$;

-- The album's thread, oldest first. Deleted comments keep their place with body null (replies still quote
-- them as deleted); comments with 3+ reports are left out.
create function public.album_comments(p_album text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with visible as (
    select c.* from public.comments c
    where c.album_id = p_album
      and (select count(*) from public.comment_reports r where r.comment_id = c.id) < 3
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'body', case when c.deleted_at is null then c.body end,
    'deleted', c.deleted_at is not null,
    'createdAt', c.created_at,
    'handle', public.comment_handle(c.user_id),
    'heat', public.comment_heat(c.user_id, c.album_id),
    'mine', c.user_id = (select auth.uid()),
    'replyTo', case when q.id is not null then jsonb_build_object(
      'id', q.id,
      'handle', public.comment_handle(q.user_id),
      'body', case when q.deleted_at is null then left(q.body, 140) end
    ) end,
    'reactions', coalesce((
      select jsonb_agg(jsonb_build_object('emoji', x.emoji, 'count', x.n, 'mine', x.mine) order by x.first)
      from (
        select r.emoji, count(*) as n, bool_or(r.user_id = (select auth.uid())) as mine, min(r.created_at) as first
        from public.comment_reactions r where r.comment_id = c.id group by r.emoji
      ) x
    ), '[]'::jsonb)
  ) order by c.created_at), '[]'::jsonb)
  from visible c left join public.comments q on q.id = c.reply_to
$$;

-- Live comment counts for one album (the badge on the Comments button).
create function public.comment_count(p_album text) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.comments c
  where c.album_id = p_album and c.deleted_at is null
    and (select count(*) from public.comment_reports r where r.comment_id = c.id) < 3
$$;

-- Delete your own comment (kept as "deleted" so replies to it still make sense).
create function public.delete_comment(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.comments set deleted_at = now(), body = '[deleted]'
  where id = p_id and user_id = (select auth.uid()) and deleted_at is null
$$;

revoke all on function public.comments_check() from public, anon, authenticated;
revoke all on function public.comment_handle(uuid) from public, anon, authenticated;
revoke all on function public.comment_heat(uuid, text) from public, anon, authenticated;
revoke all on function public.album_comments(text) from public, anon;
revoke all on function public.comment_count(text) from public, anon;
revoke all on function public.delete_comment(uuid) from public, anon;
grant execute on function public.album_comments(text) to authenticated;
grant execute on function public.comment_count(text) to authenticated;
grant execute on function public.delete_comment(uuid) to authenticated;
