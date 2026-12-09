-- 0191_item_view_counts.sql
-- Views each public product of a shop got in the last 90 days, for the store page's Popular row and Popular sort.
-- Reads the daily rollup business_event_daily (0082), so the cost follows the shop's days, never raw events. Only public items are
-- returned, and only a number: nothing about who looked. Additive and safe to run again.

create or replace function public.public_item_views(p_business_id uuid)
returns table (item_id uuid, views integer)
language sql stable security definer set search_path = public set statement_timeout = '2s' as
$$
  select d.item_id, least(sum(d.n), 2147483647)::integer as views
  from public.business_event_daily d
  join public.public_items i on i.id = d.item_id and i.business_id = d.business_id
  where d.business_id = p_business_id
    and d.type = 'view'
    and d.item_id is not null
    and d.day >= (now() at time zone 'Africa/Nairobi')::date - 90
  group by d.item_id
$$;

revoke all on function public.public_item_views(uuid) from public;
grant execute on function public.public_item_views(uuid) to anon, authenticated, service_role;
