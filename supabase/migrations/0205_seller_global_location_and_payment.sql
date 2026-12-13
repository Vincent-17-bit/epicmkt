-- 0205_seller_global_location_and_payment.sql
-- 1. A seller can set and move the shop pin anywhere on Earth. seller_set_location (0066) only accepted a box around Kenya
--    (lat -5 to 5.5, lng 33.5 to 42), so a shop in any other country could not save its pin. The pin must still be a real
--    point on Earth (lat -90 to 90, lng -180 to 180), so a mistyped value never reaches the public map or search.
-- 2. seller_payment_other(): the other way to pay (site_settings key 'payment_other', see supabase/set-payment-other.sql) and the
--    shop's own country, so a seller outside Kenya is shown how to pay instead of an M-Pesa prompt that cannot reach them.
-- Safe to run more than once. Rollback: re-run seller_set_location from 0066 and drop function public.seller_payment_other().

create or replace function public.seller_set_location(p_lat double precision, p_lng double precision, p_address text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_row public.businesses;
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_lat is null or p_lng is null
     or p_lat <> p_lat or p_lng <> p_lng
     or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_location' using errcode = 'P0001';
  end if;
  if p_address is not null and char_length(p_address) > 200 then raise exception 'invalid_address' using errcode = 'P0001'; end if;

  perform 1 from public.businesses b where b.id = v_biz for update;
  update public.businesses b set
    lat = round(p_lat::numeric, 6)::double precision,
    lng = round(p_lng::numeric, 6)::double precision,
    address = case when p_address is null then b.address else nullif(btrim(p_address), '') end
  where b.id = v_biz
  returning * into v_row;

  perform public.write_audit(v_biz, 'location_updated', 'business', v_biz::text,
    jsonb_build_object('lat', v_row.lat, 'lng', v_row.lng));
  return jsonb_build_object('lat', v_row.lat, 'lng', v_row.lng, 'address', v_row.address);
end $$;

revoke all on function public.seller_set_location(double precision, double precision, text) from public, anon;
grant execute on function public.seller_set_location(double precision, double precision, text) to authenticated, service_role;

create or replace function public.seller_payment_other() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'country', public.business_home_country(public.my_business_id()),
    'other', (select s.value from public.site_settings s where s.key = 'payment_other'))
   where public.my_business_id() is not null
$$;
revoke all on function public.seller_payment_other() from public, anon;
grant execute on function public.seller_payment_other() to authenticated, service_role;
