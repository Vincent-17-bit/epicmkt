-- 0176_card_tier_prices.sql
-- public_items_tier_from(ids): the lowest quantity-tier price of each listed PUBLIC item (its own tiers and its options' tiers), so a card can say
-- "from KES x per sack". One call per page of cards. Items without tiers are not returned; at most 200 ids are read.

create or replace function public.public_items_tier_from(p_ids uuid[]) returns table (item_id uuid, price numeric, min_qty integer)
language sql stable security definer set search_path = public as $$
  with ids as (select pi.id from public.public_items pi where pi.id = any(p_ids[1:200])),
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

revoke all on function public.public_items_tier_from(uuid[]) from public;
grant execute on function public.public_items_tier_from(uuid[]) to anon, authenticated, service_role;
