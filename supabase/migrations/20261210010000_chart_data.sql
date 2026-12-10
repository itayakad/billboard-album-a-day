-- Reference data for building album and movie pages on demand: the full Billboard 200 history and the ranking
-- models' output (rankings.csv, movies/rankings.csv). Loaded and refreshed by scripts/sync_supabase.py through
-- the load-data Edge Function. Public read; writes only with the service role.

create table public.chart_weeks (
  -- sha1(normalize(title)|normalize(performer))[:10], the same id as collection.json
  album_id text not null,
  week date not null,
  rank smallint not null,
  primary key (album_id, week)
);

create table public.album_rankings (
  album_id text primary key,
  rank int not null,
  title text not null,
  performer text not null,
  debut_week date,
  peak smallint,
  weeks_charted int,
  score real,
  critic_score real
);
create index album_rankings_rank_idx on public.album_rankings (rank);

create table public.movie_rankings (
  film_id text primary key,
  rank int not null,
  title text not null,
  year smallint,
  imdb_id text,
  rt_id text,
  gross bigint,
  boxoffice_adj bigint,
  critic real,
  audience real,
  imdb_rating real,
  score real
);
create index movie_rankings_rank_idx on public.movie_rankings (rank);
create index movie_rankings_imdb_idx on public.movie_rankings (imdb_id);

alter table public.chart_weeks enable row level security;
alter table public.album_rankings enable row level security;
alter table public.movie_rankings enable row level security;
create policy "public read" on public.chart_weeks for select to anon, authenticated using (true);
create policy "public read" on public.album_rankings for select to anon, authenticated using (true);
create policy "public read" on public.movie_rankings for select to anon, authenticated using (true);

-- Upload tokens for the load-data function (SHA-256 of the token; RLS with no policies: service role only).
create table public.load_tokens (
  hash text primary key,
  created_at timestamptz not null default now()
);
alter table public.load_tokens enable row level security;
