-- 0181: delivery is only "this shop delivers" or "pickup"; overseas shipping shows no cost anywhere.
-- Removes every delivery cost: the shop's fee, radius and minimum order and delivery notes (0114), the distance bands (0178), and the fee,
-- area, time, notes and pickup extras of an item's own delivery (0138). An item keeps only its mode: custom (this item is delivered) or none
-- (pickup only). The shop's delivery_area column stays: it is the profile text, not part of delivery settings.
-- This deletes data: the stored fees, radii, minimum orders, notes and bands are gone after it runs. Run it once the app version that no
-- longer reads them is live; the app of this change tolerates both.

alter table public.items drop constraint if exists items_delivery_valid;

update public.items set delivery = jsonb_build_object('mode', delivery ->> 'mode')
 where delivery is not null and jsonb_typeof(delivery) = 'object'
   and exists (select 1 from jsonb_object_keys(delivery) k where k <> 'mode');

create or replace function public.item_delivery_valid(d jsonb) returns boolean
language sql immutable parallel safe as $$
  select d is null or jsonb_typeof(d) = 'null' or (
    jsonb_typeof(d) = 'object'
    and d ->> 'mode' in ('custom', 'none')
    and not exists (select 1 from jsonb_object_keys(d) k where k <> 'mode'))
$$;

alter table public.items add constraint items_delivery_valid check (public.item_delivery_valid(delivery));

drop function if exists public.seller_set_delivery_bands(jsonb);
drop function if exists public.seller_delivery_bands();
drop function if exists public.seller_set_delivery(boolean, numeric, numeric, text, numeric, text);
drop table if exists public.business_delivery_bands;

alter table public.businesses drop constraint if exists businesses_delivery_ck;
alter table public.businesses
  drop column if exists delivery_fee,
  drop column if exists delivery_radius_km,
  drop column if exists delivery_min_order,
  drop column if exists delivery_notes;

create or replace function public.seller_set_delivery(p_offers boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_row public.businesses;
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_offers is null then raise exception 'invalid_offers' using errcode = 'P0001'; end if;
  if p_offers and not public.plan_feature_on(v_biz, 'delivery') then raise exception 'feature_off' using errcode = 'P0001', detail = 'delivery'; end if;

  perform 1 from public.businesses b where b.id = v_biz for update;
  update public.businesses b set delivers = p_offers where b.id = v_biz returning * into v_row;

  perform public.write_audit(v_biz, 'delivery_updated', 'business', v_biz::text, jsonb_build_object('offers', p_offers));
  return public.business_delivery(v_row);
end $$;

revoke all on function public.seller_set_delivery(boolean) from public, anon;
grant execute on function public.seller_set_delivery(boolean) to authenticated, service_role;

-- What the public shop view carries as `delivery`: whether the shop delivers, and its overseas shipping. Runs as its owner (see 0180).
create or replace function public.business_delivery(b public.businesses) returns jsonb
language sql stable security definer set search_path = public as $$
  with ov as (
    select case when o.ships and cardinality(o.countries) > 0
             then jsonb_build_object('ships', true, 'countries', to_jsonb(o.countries), 'note', nullif(btrim(o.note), '')) end as obj
      from (select 1) x left join public.business_overseas o on o.business_id = b.id
  )
  select jsonb_strip_nulls(jsonb_build_object('offers', coalesce(b.delivers, false) and public.plan_feature_on(b.id, 'delivery'), 'overseas', ov.obj))
  from ov
$$;
grant execute on function public.business_delivery(public.businesses) to anon, authenticated, service_role;
