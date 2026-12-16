-- The weekend box office chart for every ranked film (movies/boxoffice_weekends.csv matched to
-- movies/rankings.csv by scripts/movie_chart_history.py): the movie version of chart_weeks. The build-item
-- function reads it for a Fan Pick movie's chart run. Loaded by scripts/sync_supabase.py; public read.

create table public.movie_weeks (
  -- movies/rankings.csv film_id (movie_rankings.film_id)
  film_id text not null,
  -- the weekend's Friday
  week date not null,
  rank smallint not null,
  primary key (film_id, week)
);

alter table public.movie_weeks enable row level security;
create policy "public read" on public.movie_weeks for select to anon, authenticated using (true);
