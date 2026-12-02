-- 0180: public_businesses reads again for visitors.
-- business_delivery(b) is called by the public_businesses view as whoever is reading. Since 0178 it reads business_delivery_bands and
-- since 0179 business_overseas, and both tables are closed to anon and authenticated, so every read of the view failed with
-- "permission denied for table business_overseas" (the shop page said "We could not load this business"). The function returns only what
-- a shop publishes, so it now runs as its owner, with a fixed search_path, like the other public readers. The tables stay closed.
-- Rollback: re-run the business_delivery definition from 0179 (the shop list then fails for visitors again).

create or replace function public.business_delivery(b public.businesses) returns jsonb
language sql stable security definer set search_path = public as $$
  with bands as (
    select jsonb_agg(jsonb_build_object('upToKm', d.up_to_km, 'fee', d.fee) order by d.position) as list, max(d.up_to_km) as last_km
      from public.business_delivery_bands d where d.business_id = b.id
  ), ov as (
    select case when o.ships and cardinality(o.countries) > 0
             then jsonb_build_object('ships', true, 'countries', to_jsonb(o.countries), 'note', nullif(btrim(o.note), '')) end as obj
      from (select 1) x left join public.business_overseas o on o.business_id = b.id
  )
  select jsonb_strip_nulls(case when coalesce(b.delivers, false) and public.plan_feature_on(b.id, 'delivery')
    then jsonb_build_object('offers', true,
           'fee', case when bands.list is null then b.delivery_fee end,
           'radiusKm', coalesce(bands.last_km, b.delivery_radius_km),
           'bands', bands.list,
           'area', nullif(btrim(b.delivery_area), ''), 'minOrder', b.delivery_min_order, 'notes', nullif(btrim(b.delivery_notes), ''),
           'overseas', ov.obj)
    else jsonb_build_object('offers', false, 'overseas', ov.obj) end)
  from bands, ov
$$;
grant execute on function public.business_delivery(public.businesses) to anon, authenticated, service_role;
