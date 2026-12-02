-- 0179_overseas_shipping.sql
-- Overseas shipping, additive. A shop says it ships abroad and to which countries (business_overseas); an item can be Kenya only or exclude single
-- countries (items.local_only, items.blocked_countries). business_delivery(b) (0178) also carries { overseas: { ships, countries, note } } so every
-- public view that already shows the shop's delivery shows it; public_items gains local_only and blocked_countries at the end. A shop that does not
-- ship abroad publishes nothing new. Country codes are ISO 3166-1 alpha-2 and never KE (home).
-- Rollback: drop function public.seller_shipping(); drop function public.seller_set_shipping(boolean, text[], text);
--           drop function public.seller_item_shipping(uuid); drop function public.seller_set_item_shipping(uuid, boolean, text[]);
--           drop table public.business_overseas; alter table public.items drop column local_only, drop column blocked_countries;
--           and re-run the business_delivery definition from 0178 and the public_items definition from 0175.

create or replace function public.shipping_codes_valid(p text[]) returns boolean
language sql immutable as $$
  select p is not null and cardinality(p) <= 60 and not exists (select 1 from unnest(p) c where c is null or c !~ '^[A-Z]{2}$' or c = 'KE')
    and cardinality(p) = (select count(distinct c) from unnest(p) c)
$$;

create table if not exists public.business_overseas (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  ships boolean not null default false,
  countries text[] not null default '{}',
  note text,
  constraint business_overseas_countries check (public.shipping_codes_valid(countries)),
  constraint business_overseas_note check (note is null or char_length(note) <= 200)
);
alter table public.business_overseas enable row level security;
revoke all on public.business_overseas from public, anon, authenticated;

alter table public.items add column if not exists local_only boolean not null default false;
alter table public.items add column if not exists blocked_countries text[] not null default '{}';
alter table public.items drop constraint if exists items_blocked_countries_valid;
alter table public.items add constraint items_blocked_countries_valid check (public.shipping_codes_valid(blocked_countries));


create or replace function public.business_delivery(b public.businesses) returns jsonb
language sql stable as $$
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

-- public_items: the 0175 definition with local_only and blocked_countries appended at the end
create or replace view public.public_items with (security_barrier = true) as
select
  i.id, i.business_id, i.name, i.description, i.section, i.price, i.price_max, i.price_type, i.unit,
  i.availability, i.sort, i.created_at,
  coalesce((select jsonb_agg(m.path order by m.sort, m.created_at, m.id) from public.item_media m where m.item_id = i.id and m.kind = 'image'), '[]'::jsonb) as image_paths,
  coalesce((select jsonb_agg(m.path order by m.sort, m.created_at, m.id) from public.item_media m where m.item_id = i.id and m.kind = 'video'), '[]'::jsonb) as video_paths,
  case when i.track_stock and i.show_stock_count and i.availability = 'limited_stock' and i.stock_count > 0 then i.stock_count end as stock_left,
  i.brand, i.short_description, i.highlights, i.specs, i.includes, i.terms, i.pack_size,
  coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path, 'kind', m.kind, 'duration', m.duration_sec, 'role', m.role,
      'optionIds', to_jsonb(array(select u from unnest(m.option_ids) as u where public.item_has_option_value(i.id, u))))
      order by m.sort, m.created_at, m.id)
    from public.item_media m where m.item_id = i.id and m.kind in ('image', 'video')), '[]'::jsonb) as media,
  coalesce((select jsonb_agg(jsonb_build_object('id', x.e ->> 'id', 'label', x.e ->> 'label', 'price', (x.e ->> 'price')::numeric) order by x.n)
    from jsonb_array_elements(case when jsonb_typeof(i.variants) = 'array' then i.variants else '[]'::jsonb end) with ordinality as x(e, n)
    where coalesce(x.e ->> 'stock', '') <> '0'), '[]'::jsonb) as variants,
  i.price_min, i.price_high, i.has_options, i.department_id, i.product_type_id, i.has_3d,
  case
    when exists (select 1 from public.item_variants v where v.item_id = i.id)
      then (select count(*) from public.item_variants v where v.item_id = i.id and v.status <> 'unavailable')::int
    when jsonb_typeof(i.variants) = 'array' then jsonb_array_length(i.variants)
    else 0
  end as option_count,
  coalesce((select jsonb_agg(case when jsonb_typeof(x.e) = 'string' then (select to_jsonb(m.path) from public.item_media m where m.id::text = x.e #>> '{}' and m.item_id = i.id) else 'null'::jsonb end order by x.n)
    from jsonb_array_elements(i.include_media) with ordinality as x(e, n)), '[]'::jsonb) as include_media,
  -- An item's own delivery shows only while the shop's plan has delivery (like the shop's own, business_delivery in 0124).
  case when i.delivery ->> 'mode' = 'custom' and not public.plan_feature_on(i.business_id, 'delivery') then null else i.delivery end as delivery,
  i.notices,
  coalesce((select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'label', x.e ->> 'label', 'caption', x.e ->> 'caption') order by x.n)
    from jsonb_array_elements(i.gallery) with ordinality as x(e, n)
    join public.item_media m on m.id::text = x.e ->> 'id' and m.item_id = i.id and m.kind = 'extra'), '[]'::jsonb) as gallery,
  case when i.brand_page is null then null else jsonb_build_object(
    'banner', (select jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height) from public.item_media m
                where m.id::text = i.brand_page ->> 'banner' and m.item_id = i.id and m.kind = 'extra'),
    'cards', coalesce((select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'caption', x.e ->> 'caption') order by x.n)
      from jsonb_array_elements(coalesce(i.brand_page -> 'cards', '[]'::jsonb)) with ordinality as x(e, n)
      join public.item_media m on m.id::text = x.e ->> 'id' and m.item_id = i.id and m.kind = 'extra'), '[]'::jsonb)) end as brand_page,
  i.measure_min, i.measure_step,
  i.local_only, i.blocked_countries
from public.items i
join public.businesses b on b.id = i.business_id
where public.business_is_visible(b) and i.visible and not i.draft and not i.hidden_by_admin and not i.removed_by_admin
  and public.item_is_listed(i.availability);

create or replace function public.seller_shipping() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ships', o.ships, 'countries', to_jsonb(o.countries), 'note', coalesce(o.note, ''))
                     from public.business_overseas o where o.business_id = public.my_business_id()),
                  jsonb_build_object('ships', false, 'countries', '[]'::jsonb, 'note', ''))
$$;
revoke all on function public.seller_shipping() from public, anon;
grant execute on function public.seller_shipping() to authenticated, service_role;

create or replace function public.seller_set_shipping(p_ships boolean, p_countries text[], p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_codes text[] := coalesce(array(select upper(btrim(c)) from unnest(coalesce(p_countries, '{}')) c), '{}');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_ships is null then raise exception 'invalid_shipping' using errcode = 'P0001'; end if;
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

create or replace function public.seller_item_shipping(p_item uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('localOnly', i.local_only, 'blocked', to_jsonb(i.blocked_countries))
                     from public.items i where i.id = p_item and i.business_id = public.my_business_id()),
                  jsonb_build_object('localOnly', false, 'blocked', '[]'::jsonb))
$$;
revoke all on function public.seller_item_shipping(uuid) from public, anon;
grant execute on function public.seller_item_shipping(uuid) to authenticated, service_role;

create or replace function public.seller_set_item_shipping(p_item uuid, p_local_only boolean, p_blocked text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_codes text[] := coalesce(array(select upper(btrim(c)) from unnest(coalesce(p_blocked, '{}')) c), '{}');
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_local_only is null then raise exception 'invalid_local_only' using errcode = 'P0001'; end if;
  if not public.shipping_codes_valid(v_codes) then raise exception 'invalid_countries' using errcode = 'P0001'; end if;
  update public.items set local_only = p_local_only, blocked_countries = case when p_local_only then '{}' else v_codes end
    where id = p_item and business_id = v_biz;
  if not found then raise exception 'item_not_found' using errcode = 'P0001'; end if;
  perform public.write_audit(v_biz, 'item_shipping_updated', 'item', p_item::text, jsonb_build_object('localOnly', p_local_only, 'blocked', cardinality(v_codes)));
  return public.seller_item_shipping(p_item);
end $$;
revoke all on function public.seller_set_item_shipping(uuid, boolean, text[]) from public, anon;
grant execute on function public.seller_set_item_shipping(uuid, boolean, text[]) to authenticated, service_role;
