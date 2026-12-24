-- 0219_store_tier_from.sql
-- public_store_tier_from(business): the lowest quantity-tier price of every PUBLIC item of one shop, in ONE call that needs no item ids.
-- Opening a store used to read the products first and only then ask for their tier prices with the ids (two calls one after the other);
-- with this the two run side by side. Same rule as public_items_tier_from (0176): the item's own tiers and its options' tiers; items without
-- tiers are not returned; at most the shop's first 1000 listed items are read.

create or replace function public.public_store_tier_from(p_business uuid) returns table (item_id uuid, price numeric, min_qty integer)
language sql stable security definer set search_path = public as $$
  with ids as (select pi.id from public.public_items pi where pi.business_id = p_business limit 1000),
  sets as (
    select i.id, i.price_tiers as tiers from public.items i join ids on ids.id = i.id where i.price_tiers is not null
    union all
    select v.item_id, v.price_tiers from public.item_variants v join ids on ids.id = v.item_id where v.price_tiers is not null
  ),
  flat as (
    select s.id, (e ->> 'unitPrice')::numeric as price, (e ->> 'minQty')::integer as min_qty
      from sets s cross join lateral jsonb_array_elements(s.tiers) e
  )
  select distinct on (f.id) f.id, f.price, f.min_qty from flat f order by f.id, f.price, f.min_qty
$$;

revoke all on function public.public_store_tier_from(uuid) from public;
grant execute on function public.public_store_tier_from(uuid) to anon, authenticated, service_role;
