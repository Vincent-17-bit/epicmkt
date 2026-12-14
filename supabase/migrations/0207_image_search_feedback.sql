create table if not exists public.image_search_feedback (
  id bigint generated always as identity primary key,
  search_id uuid not null,
  event text not null check (event in ('shown', 'open')),
  rank int not null check (rank between 1 and 200),
  layout text not null check (layout in ('best', 'closest', 'chips')),
  item_id uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists image_search_feedback_search_idx on public.image_search_feedback (search_id);
create index if not exists image_search_feedback_created_idx on public.image_search_feedback (created_at);
create index if not exists image_search_feedback_item_idx on public.image_search_feedback (item_id, event);

alter table public.image_search_feedback enable row level security;
revoke all on public.image_search_feedback from public, anon, authenticated;

create or replace function public.record_image_search_event(
  p_search_id uuid,
  p_event text,
  p_rank int,
  p_layout text,
  p_item_id uuid
)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  seen int;
  shown int;
begin
  if p_search_id is null or p_item_id is null then return false; end if;
  if p_event is null or p_event not in ('shown', 'open') then return false; end if;
  if p_layout is null or p_layout not in ('best', 'closest', 'chips') then return false; end if;
  if p_rank is null or p_rank < 1 or p_rank > 200 then return false; end if;
  if p_event = 'shown' and p_rank <> 1 then return false; end if;
  if not exists (select 1 from public.public_items pi where pi.id = p_item_id) then return false; end if;

  select count(*), count(*) filter (where event = 'shown')
  into seen, shown
  from public.image_search_feedback
  where search_id = p_search_id;

  if seen >= 25 then return false; end if;
  if p_event = 'shown' and shown >= 1 then return false; end if;
  if p_event = 'open' and shown = 0 then return false; end if;

  insert into public.image_search_feedback (search_id, event, rank, layout, item_id)
  values (p_search_id, p_event, p_rank, p_layout, p_item_id);
  return true;
end;
$$;

revoke all on function public.record_image_search_event(uuid, text, int, text, uuid) from public;
grant execute on function public.record_image_search_event(uuid, text, int, text, uuid) to anon, authenticated, service_role;

create or replace function public.image_search_report(p_days int default 30)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with since as (
    select now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365))) as at
  ), shown as (
    select distinct f.search_id, f.layout
    from public.image_search_feedback f, since s
    where f.event = 'shown' and f.created_at >= s.at
  ), opens as (
    select f.search_id, f.rank, f.created_at
    from public.image_search_feedback f, since s
    where f.event = 'open' and f.created_at >= s.at
  ), first_open as (
    select distinct on (o.search_id) o.search_id, o.rank
    from opens o
    order by o.search_id, o.created_at, o.rank
  ), by_rank as (
    select rank, count(*) as opens from opens group by rank
  )
  select jsonb_build_object(
    'days', greatest(1, least(coalesce(p_days, 30), 365)),
    'searches', (select count(*) from shown),
    'searches_with_open', (select count(*) from first_open fo join shown s on s.search_id = fo.search_id),
    'top1_rate', (select case when count(*) = 0 then null else round(count(*) filter (where fo.rank = 1)::numeric / count(*), 4) end
                  from first_open fo join shown s on s.search_id = fo.search_id),
    'top5_rate', (select case when count(*) = 0 then null else round(count(*) filter (where fo.rank <= 5)::numeric / count(*), 4) end
                  from first_open fo join shown s on s.search_id = fo.search_id),
    'opens_by_rank', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'opens', opens) order by rank) from by_rank), '[]'::jsonb),
    'by_layout', coalesce((
      select jsonb_agg(jsonb_build_object('layout', x.layout, 'searches', x.searches, 'with_open', x.with_open) order by x.layout)
      from (
        select s.layout, count(*) as searches, count(fo.search_id) as with_open
        from shown s left join first_open fo on fo.search_id = s.search_id
        group by s.layout
      ) x
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.image_search_report(int) from public, anon, authenticated;
grant execute on function public.image_search_report(int) to service_role;

create or replace function public.image_search_weak_first(p_days int default 30, p_min_shown int default 5, p_limit int default 50)
returns table (item_id uuid, name text, shown_first bigint, opened bigint, open_rate numeric)
language sql
stable
security definer
set search_path = public
as $$
  with since as (
    select now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365))) as at
  ), firsts as (
    select f.search_id, f.item_id
    from public.image_search_feedback f, since s
    where f.event = 'shown' and f.rank = 1 and f.created_at >= s.at
  ), tally as (
    select fi.item_id,
      count(*) as shown_first,
      count(*) filter (where exists (
        select 1 from public.image_search_feedback o
        where o.search_id = fi.search_id and o.event = 'open' and o.item_id = fi.item_id
      )) as opened
    from firsts fi
    group by fi.item_id
  )
  select t.item_id, it.name, t.shown_first, t.opened, round(t.opened::numeric / t.shown_first, 4)
  from tally t
  left join public.items it on it.id = t.item_id
  where t.shown_first >= greatest(1, coalesce(p_min_shown, 5))
  order by t.opened::numeric / t.shown_first asc, t.shown_first desc
  limit greatest(1, least(coalesce(p_limit, 50), 500));
$$;

revoke all on function public.image_search_weak_first(int, int, int) from public, anon, authenticated;
grant execute on function public.image_search_weak_first(int, int, int) to service_role;

create or replace function public.prune_image_search_feedback()
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  removed int;
begin
  delete from public.image_search_feedback where created_at < now() - interval '90 days';
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.prune_image_search_feedback() from public, anon, authenticated;
grant execute on function public.prune_image_search_feedback() to service_role;
