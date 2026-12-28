-- E-Chess puzzles inside the Supabase project shared with Master Leeter.
-- Only objects named chess_* belong to E-Chess. Safe to run again.
create table if not exists public.chess_puzzles (
  id text primary key,
  source text not null default 'lichess' check (source in ('lichess', 'game')),
  fen text not null,
  moves text not null,
  rating smallint not null check (rating between 0 and 4000),
  deviation smallint not null default 0,
  popularity smallint not null default 0,
  plays integer not null default 0,
  themes text[] not null default '{}',
  url text not null default '',
  opening text not null default ''
);
create index if not exists chess_puzzles_rating on public.chess_puzzles (rating);
create index if not exists chess_puzzles_themes on public.chess_puzzles using gin (themes);
comment on table public.chess_puzzles is
  'E-Chess tactics. The first move sets up the position and the solution starts with the second. CC0 data from database.lichess.org unless source is game.';

-- New public tables start with full access for browser roles here, so take it all back first.
alter table public.chess_puzzles enable row level security;
revoke all on public.chess_puzzles from public, anon, authenticated, service_role;
grant select on public.chess_puzzles to anon, authenticated, service_role;
drop policy if exists chess_puzzles_read on public.chess_puzzles;
create policy chess_puzzles_read on public.chess_puzzles for select to anon, authenticated using (true);

-- Random unseen puzzles for a rating range (upper limit exclusive), an optional theme and an optional source.
-- The version without a source is dropped, because two versions would make calls ambiguous. Calls that leave
-- out origin still work.
drop function if exists public.chess_puzzles_pick(integer, integer, text, text[], integer);
create or replace function public.chess_puzzles_pick(
  min_rating integer default 0,
  max_rating integer default 9999,
  motif text default '',
  seen text[] default '{}',
  max_rows integer default 20,
  origin text default ''
) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  result jsonb;
begin
  if cardinality(seen) > 20000 then
    raise exception 'Too many seen puzzles';
  end if;
  with matching as materialized (
    select p.id, p.id <> all (coalesce(seen, '{}')) as fresh
    from public.chess_puzzles p
    where p.rating >= min_rating and p.rating < max_rating
      and (coalesce(motif, '') = '' or p.themes @> array[motif])
      and (coalesce(origin, '') = '' or p.source = origin)
  ), chosen as (
    select id from matching where fresh order by random()
    limit greatest(1, least(50, coalesce(max_rows, 20)))
  )
  select jsonb_build_object(
    'total', (select count(*) from matching),
    'unseen', (select count(*) from matching where fresh),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(p) || jsonb_build_object('themes', array_to_string(p.themes, ' ')))
      from public.chess_puzzles p join chosen using (id)
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.chess_puzzles_pick(integer, integer, text, text[], integer, text) from public, anon, authenticated, service_role;
grant execute on function public.chess_puzzles_pick(integer, integer, text, text[], integer, text) to anon, authenticated, service_role;
