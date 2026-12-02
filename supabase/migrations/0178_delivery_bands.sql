-- 0178_delivery_bands.sql
-- Delivery by distance bands: "up to 10 km KES 100, up to 25 km KES 150". Additive: one table, one seller write, one seller read, and
-- business_delivery(b) (0124) also says { bands: [{ upToKm, fee }] } when the shop set any. The shop's own fee, radius and minimum order,
-- seller_set_delivery and the per-item delivery (0138) are untouched. A shop with no bands reads exactly as before; with bands the last band is
-- the radius and the flat fee is not published.
-- Rollback: drop function public.seller_delivery_bands(); drop function public.seller_set_delivery_bands(jsonb); drop table public.business_delivery_bands;
--           and re-run the business_delivery definition from 0124.

create table if not exists public.business_delivery_bands (
  business_id uuid not null references public.businesses (id) on delete cascade,
  position smallint not null check (position between 1 and 6),
  up_to_km numeric(5, 1) not null check (up_to_km > 0 and up_to_km <= 500),
  fee numeric(10, 2) not null check (fee >= 0 and fee <= 100000),
  primary key (business_id, position),
  unique (business_id, up_to_km)
);
alter table public.business_delivery_bands enable row level security;
revoke all on public.business_delivery_bands from public, anon, authenticated;

create or replace function public.business_delivery(b public.businesses) returns jsonb
language sql stable as $$
  with bands as (
    select jsonb_agg(jsonb_build_object('upToKm', d.up_to_km, 'fee', d.fee) order by d.position) as list, max(d.up_to_km) as last_km
      from public.business_delivery_bands d where d.business_id = b.id
  )
  select case when coalesce(b.delivers, false) and public.plan_feature_on(b.id, 'delivery')
    then jsonb_strip_nulls(jsonb_build_object('offers', true,
           'fee', case when bands.list is null then b.delivery_fee end,
           'radiusKm', coalesce(bands.last_km, b.delivery_radius_km),
           'bands', bands.list,
           'area', nullif(btrim(b.delivery_area), ''), 'minOrder', b.delivery_min_order, 'notes', nullif(btrim(b.delivery_notes), '')))
    else jsonb_build_object('offers', false) end
  from bands
$$;
grant execute on function public.business_delivery(public.businesses) to anon, authenticated, service_role;

create or replace function public.seller_delivery_bands() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('upToKm', d.up_to_km, 'fee', d.fee) order by d.position), '[]'::jsonb)
    from public.business_delivery_bands d where d.business_id = public.my_business_id()
$$;
revoke all on function public.seller_delivery_bands() from public, anon;
grant execute on function public.seller_delivery_bands() to authenticated, service_role;

create or replace function public.seller_set_delivery_bands(p_bands jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_row public.businesses;
  v_n int;
  v_i int;
  v_km numeric;
  v_fee numeric;
  v_prev numeric := 0;
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_bands is null or jsonb_typeof(p_bands) = 'null' then p_bands := '[]'::jsonb; end if;
  if jsonb_typeof(p_bands) <> 'array' or jsonb_array_length(p_bands) > 6 then raise exception 'invalid_bands' using errcode = 'P0001'; end if;
  v_n := jsonb_array_length(p_bands);
  if v_n > 0 and not public.plan_feature_on(v_biz, 'delivery') then raise exception 'feature_off' using errcode = 'P0001', detail = 'delivery'; end if;

  for v_i in 0 .. v_n - 1 loop
    if jsonb_typeof(p_bands -> v_i -> 'upToKm') is distinct from 'number' then raise exception 'invalid_radius' using errcode = 'P0001'; end if;
    if jsonb_typeof(p_bands -> v_i -> 'fee') is distinct from 'number' then raise exception 'invalid_fee' using errcode = 'P0001'; end if;
    v_km := round((p_bands -> v_i ->> 'upToKm')::numeric, 1);
    v_fee := round((p_bands -> v_i ->> 'fee')::numeric, 2);
    if v_km <= 0 or v_km > 500 then raise exception 'invalid_radius' using errcode = 'P0001'; end if;
    if v_fee < 0 or v_fee > 100000 then raise exception 'invalid_fee' using errcode = 'P0001'; end if;
    if v_km <= v_prev then raise exception 'bands_not_ascending' using errcode = 'P0001'; end if;
    v_prev := v_km;
  end loop;

  perform 1 from public.businesses b where b.id = v_biz for update;
  delete from public.business_delivery_bands where business_id = v_biz;
  insert into public.business_delivery_bands (business_id, position, up_to_km, fee)
    select v_biz, (t.ord)::smallint, round((t.e ->> 'upToKm')::numeric, 1), round((t.e ->> 'fee')::numeric, 2)
      from jsonb_array_elements(p_bands) with ordinality as t(e, ord);

  select * into v_row from public.businesses where id = v_biz;
  perform public.write_audit(v_biz, 'delivery_updated', 'business', v_biz::text, jsonb_build_object('bands', v_n));
  return public.business_delivery(v_row);
end $$;
revoke all on function public.seller_set_delivery_bands(jsonb) from public, anon;
grant execute on function public.seller_set_delivery_bands(jsonb) to authenticated, service_role;
