-- 0225: "Customers also viewed". Items that the same visitors opened on the same day, scored by overlap (cosine), never by raw counts.
--
--   item_view_daily      one row per (day, item): how many different visitors opened it. Counts every visitor, also those who opened one item.
--   item_co_view_daily   one row per (day, item_a, item_b), item_a < item_b: how many different visitors opened both. Pairs inside one
--                        shop are never stored.
--
-- A visitor is the anonymous per-day hash of business_events (0082): it cannot be followed across days, so a pair is only ever built
-- from one day. Visitors who open more than 10 different items in a day are treated as crawlers and left out of both tables.
-- refresh_item_co_views(day) rebuilds one UTC day and drops days older than 90; it is safe to run again. item_also_viewed(item) reads the
-- last 90 days and returns the best matches: shown only with at least 5 shared visitors and 20 visitors on each item, in the same product
-- type (or the same department and a shared category), listed now, from another shop, at most 2 per shop.

create table if not exists public.item_view_daily (
  day date not null,
  item_id uuid not null references public.items (id) on delete cascade,
  visitors integer not null check (visitors > 0),
  primary key (day, item_id)
);
create index if not exists item_view_daily_item_idx on public.item_view_daily (item_id, day);

create table if not exists public.item_co_view_daily (
  day date not null,
  item_a uuid not null references public.items (id) on delete cascade,
  item_b uuid not null references public.items (id) on delete cascade,
  visitors integer not null check (visitors > 0),
  primary key (day, item_a, item_b),
  check (item_a < item_b)
);
create index if not exists item_co_view_daily_a_idx on public.item_co_view_daily (item_a, day);
create index if not exists item_co_view_daily_b_idx on public.item_co_view_daily (item_b, day);

alter table public.item_view_daily enable row level security;
alter table public.item_co_view_daily enable row level security;
revoke all on public.item_view_daily from public, anon, authenticated;
revoke all on public.item_co_view_daily from public, anon, authenticated;

create or replace function public.refresh_item_co_views(p_day date default ((now() at time zone 'UTC')::date - 1)) returns void
language plpgsql volatile security definer set search_path = public set statement_timeout = '120s' set timezone = 'UTC' as
$$
declare
  v_from timestamptz := p_day::timestamp at time zone 'UTC';
  v_to timestamptz := (p_day + 1)::timestamp at time zone 'UTC';
begin
  delete from public.item_view_daily where day = p_day;
  delete from public.item_co_view_daily where day = p_day;

  with day_views as (
    select e.client_hash, e.item_id, i.business_id
    from (
      select distinct client_hash, item_id
      from public.business_events
      where type = 'view' and item_id is not null and created_at >= v_from and created_at < v_to
    ) e
    join public.items i on i.id = e.item_id
  ),
  visitors as (
    select client_hash from day_views group by client_hash having count(*) <= 10
  ),
  kept as (
    select d.client_hash, d.item_id, d.business_id from day_views d join visitors v on v.client_hash = d.client_hash
  )
  insert into public.item_view_daily (day, item_id, visitors)
  select p_day, item_id, count(*) from kept group by item_id;

  with day_views as (
    select e.client_hash, e.item_id, i.business_id
    from (
      select distinct client_hash, item_id
      from public.business_events
      where type = 'view' and item_id is not null and created_at >= v_from and created_at < v_to
    ) e
    join public.items i on i.id = e.item_id
  ),
  visitors as (
    select client_hash from day_views group by client_hash having count(*) <= 10
  ),
  kept as (
    select d.client_hash, d.item_id, d.business_id from day_views d join visitors v on v.client_hash = d.client_hash
  )
  insert into public.item_co_view_daily (day, item_a, item_b, visitors)
  select p_day, a.item_id, b.item_id, count(*)
  from kept a
  join kept b on b.client_hash = a.client_hash and a.item_id < b.item_id and a.business_id <> b.business_id
  group by a.item_id, b.item_id;

  delete from public.item_view_daily where day < p_day - 90;
  delete from public.item_co_view_daily where day < p_day - 90;
end $$;
revoke all on function public.refresh_item_co_views(date) from public, anon, authenticated;
grant execute on function public.refresh_item_co_views(date) to service_role;

create or replace function public.item_also_viewed(p_item uuid, p_limit integer default 24)
returns table (item_id uuid, score real)
language plpgsql stable security definer set search_path = public set statement_timeout = '3s' set timezone = 'UTC' as
$$
declare
  c_days constant integer := 90;
  c_min_shared constant integer := 5;
  c_min_views constant integer := 20;
  c_per_shop constant integer := 2;
  v_from date := (now() at time zone 'UTC')::date - c_days;
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 48);
  v_seed record;
  v_views integer;
begin
  select pi.id, pi.business_id, pi.product_type_id, pi.department_id, pt.category_ids
    into v_seed
  from public.public_items pi
  left join public.product_types pt on pt.id = pi.product_type_id
  where pi.id = p_item;
  if v_seed.id is null or v_seed.product_type_id is null then
    return;
  end if;

  select coalesce(sum(d.visitors), 0) into v_views from public.item_view_daily d where d.item_id = p_item and d.day >= v_from;
  if v_views < c_min_views then
    return;
  end if;

  return query
  with pairs as (
    select case when p.item_a = p_item then p.item_b else p.item_a end as other, sum(p.visitors)::integer as shared
    from public.item_co_view_daily p
    where p.day >= v_from and (p.item_a = p_item or p.item_b = p_item)
    group by 1
    having sum(p.visitors) >= c_min_shared
  ),
  scored as (
    select p.other, p.shared, (select sum(d.visitors) from public.item_view_daily d where d.item_id = p.other and d.day >= v_from) as other_views
    from pairs p
  ),
  ranked as (
    select s.other, (s.shared / sqrt(v_views::double precision * s.other_views))::real as sc, pi.business_id
    from scored s
    join public.public_items pi on pi.id = s.other
    left join public.product_types pt on pt.id = pi.product_type_id
    where s.other_views >= c_min_views
      and pi.business_id <> v_seed.business_id
      and pi.product_type_id is not null
      and (
        pi.product_type_id = v_seed.product_type_id
        or (pi.department_id is not distinct from v_seed.department_id and pi.department_id is not null and pt.category_ids && v_seed.category_ids)
      )
  ),
  per_shop as (
    select r.other, r.sc, row_number() over (partition by r.business_id order by r.sc desc, r.other) as shop_rank
    from ranked r
  )
  select ps.other, ps.sc
  from per_shop ps
  where ps.shop_rank <= c_per_shop
  order by ps.sc desc, ps.other
  limit v_limit;
end $$;
revoke all on function public.item_also_viewed(uuid, integer) from public;
grant execute on function public.item_also_viewed(uuid, integer) to anon, authenticated, service_role;

create or replace function public.admin_job_names() returns text[]
language sql immutable as $$ select array['dispatch-messages', 'daily-lifecycle', 'proofs-purge', 'media-gc', 'search-rollups', 'pay-reconcile', 'trending', 'deletion-expiry', 'item-co-views'] $$;

do $$
begin
  perform public.refresh_item_co_views((now() at time zone 'UTC')::date - 2);
  perform public.refresh_item_co_views((now() at time zone 'UTC')::date - 1);
exception when others then
  raise notice 'item_co_views not filled yet (%); the daily job will fill it', sqlerrm;
end $$;
