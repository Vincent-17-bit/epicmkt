-- 0203_shipping_home_country.sql
-- Local dispatch and overseas shipping follow the shop's own country (businesses.country, set from the seller application),
-- not Kenya. "Overseas" means every country except the shop's own, and any country in the world can be chosen.
--   * shipping_codes_valid no longer rejects 'KE' (a Ugandan shop may ship to Kenya) and allows up to 250 codes.
--   * seller_set_shipping / seller_set_item_shipping drop the shop's own country from the list instead of storing it.
--   * business_delivery carries the shop's country, so the public pages can say "Uganda only" rather than "Kenya only".
--   * seller_shipping returns the shop's country as `home`, for the seller screens.
-- Shops with no country keep Kenya as their home, the same as before.
-- Rollback: re-run shipping_codes_valid, seller_shipping, seller_set_shipping and seller_set_item_shipping from 0179 and business_delivery from 0181.

create or replace function public.shipping_codes_valid(p text[]) returns boolean
language sql immutable as $$
  select p is not null and cardinality(p) <= 250 and not exists (select 1 from unnest(p) c where c is null or c !~ '^[A-Z]{2}$')
    and cardinality(p) = (select count(distinct c) from unnest(p) c)
$$;

create or replace function public.business_home_country(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select upper(b.country) from public.businesses b where b.id = p_business and b.country ~ '^[A-Za-z]{2}$'), 'KE')
$$;
revoke all on function public.business_home_country(uuid) from public, anon;
grant execute on function public.business_home_country(uuid) to authenticated, service_role;

create or replace function public.business_delivery(b public.businesses) returns jsonb
language sql stable security definer set search_path = public as $$
  with ov as (
    select case when o.ships and cardinality(o.countries) > 0
             then jsonb_build_object('ships', true, 'countries', to_jsonb(array_remove(o.countries, upper(coalesce(b.country, 'KE')))), 'note', nullif(btrim(o.note), '')) end as obj
      from (select 1) x left join public.business_overseas o on o.business_id = b.id
  )
  select jsonb_strip_nulls(jsonb_build_object('offers', coalesce(b.delivers, false) and public.plan_feature_on(b.id, 'delivery'),
                                              'country', upper(coalesce(nullif(b.country, ''), 'KE')), 'overseas', ov.obj))
  from ov
$$;
grant execute on function public.business_delivery(public.businesses) to anon, authenticated, service_role;

create or replace function public.seller_shipping() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ships', o.ships, 'countries', to_jsonb(array_remove(o.countries, public.business_home_country(o.business_id))),
                                             'note', coalesce(o.note, ''), 'home', public.business_home_country(o.business_id))
                     from public.business_overseas o where o.business_id = public.my_business_id()),
                  jsonb_build_object('ships', false, 'countries', '[]'::jsonb, 'note', '', 'home', public.business_home_country(public.my_business_id())))
$$;
revoke all on function public.seller_shipping() from public, anon;
grant execute on function public.seller_shipping() to authenticated, service_role;

create or replace function public.seller_set_shipping(p_ships boolean, p_countries text[], p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_home text := public.business_home_country(v_biz);
  v_codes text[] := coalesce(array(select upper(btrim(c)) from unnest(coalesce(p_countries, '{}')) c), '{}');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_ships is null then raise exception 'invalid_shipping' using errcode = 'P0001'; end if;
  v_codes := array_remove(v_codes, v_home);
  if not public.shipping_codes_valid(v_codes) then raise exception 'invalid_countries' using errcode = 'P0001'; end if;
  if p_ships and cardinality(v_codes) = 0 then raise exception 'countries_required' using errcode = 'P0001'; end if;
  if v_note is not null and char_length(v_note) > 200 then raise exception 'invalid_note' using errcode = 'P0001'; end if;
  insert into public.business_overseas (business_id, ships, countries, note) values (v_biz, p_ships, v_codes, v_note)
    on conflict (business_id) do update set ships = excluded.ships, countries = excluded.countries, note = excluded.note;
  perform public.write_audit(v_biz, 'shipping_updated', 'business', v_biz::text, jsonb_build_object('ships', p_ships, 'countries', cardinality(v_codes)));
  return public.seller_shipping();
end $$;
revoke all on function public.seller_set_shipping(boolean, text[], text) from public, anon;
grant execute on function public.seller_set_shipping(boolean, text[], text) to authenticated, service_role;

create or replace function public.seller_set_item_shipping(p_item uuid, p_local_only boolean, p_blocked text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_home text := public.business_home_country(v_biz);
  v_codes text[] := coalesce(array(select upper(btrim(c)) from unnest(coalesce(p_blocked, '{}')) c), '{}');
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_local_only is null then raise exception 'invalid_local_only' using errcode = 'P0001'; end if;
  v_codes := array_remove(v_codes, v_home);
  if not public.shipping_codes_valid(v_codes) then raise exception 'invalid_countries' using errcode = 'P0001'; end if;
  update public.items set local_only = p_local_only, blocked_countries = case when p_local_only then '{}' else v_codes end
    where id = p_item and business_id = v_biz;
  if not found then raise exception 'item_not_found' using errcode = 'P0001'; end if;
  perform public.write_audit(v_biz, 'item_shipping_updated', 'item', p_item::text, jsonb_build_object('localOnly', p_local_only, 'blocked', cardinality(v_codes)));
  return public.seller_item_shipping(p_item);
end $$;
revoke all on function public.seller_set_item_shipping(uuid, boolean, text[]) from public, anon;
grant execute on function public.seller_set_item_shipping(uuid, boolean, text[]) to authenticated, service_role;
