-- 0175_item_measure.sql
-- An item may narrow its type's minimum and step (measure_min, measure_step), and a measured type's unit comes from the type.
-- Additive: two nullable columns, one check, one guard, public_items and seller_product_types carry the new values, seller_save_item passes them through. Existing rows stay null and read the type's values; existing free-text units are left as they are.
-- Rollback (nothing else depends on it):
--   drop trigger if exists items_measure_guard on public.items; drop function if exists public.items_measure_guard();
--   alter table public.items drop constraint if exists items_measure_ck; (the view and functions below are the previous bodies minus the new lines)

alter table public.items add column if not exists measure_min numeric;
alter table public.items add column if not exists measure_step numeric;

alter table public.items drop constraint if exists items_measure_ck;
alter table public.items add constraint items_measure_ck check (
  (measure_min is null and measure_step is null)
  or (measure_min is not null and measure_step is not null and measure_min > 0 and measure_step > 0 and measure_min <= 100000 and measure_step <= measure_min
      and abs(round(measure_min / measure_step) - measure_min / measure_step) < 0.000001)
);

create or replace function public.items_measure_guard() returns trigger
language plpgsql set search_path = public as $$
declare
  t public.product_types;
  v_tstep numeric;
  v_tmin numeric;
  v_tunit text;
begin
  select * into t from public.product_types where id = new.product_type_id;
  v_tstep := case when t.quantity_mode = 'measure' then nullif(t.extras ->> 'measureStep', '')::numeric end;
  v_tmin := coalesce(nullif(t.extras ->> 'measureMin', '')::numeric, v_tstep);
  v_tunit := case when v_tstep is not null then nullif(t.extras ->> 'measureUnit', '') end;

  if new.measure_min is not null then
    if v_tstep is null
       or new.measure_step < v_tstep - 0.000001
       or abs(round(new.measure_step / v_tstep) - new.measure_step / v_tstep) >= 0.000001
       or new.measure_min < v_tmin - 0.000001
       or abs(round(new.measure_min / v_tstep) - new.measure_min / v_tstep) >= 0.000001 then
      raise exception 'invalid_item_measure' using errcode = 'P0001';
    end if;
  end if;

  if v_tunit is not null and new.unit is not null and new.unit is distinct from v_tunit
     and (tg_op = 'INSERT' or new.unit is distinct from old.unit or old.product_type_id is distinct from new.product_type_id) then
    raise exception 'unit_from_type' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists items_measure_guard on public.items;
create trigger items_measure_guard before insert or update of unit, measure_min, measure_step, product_type_id on public.items
  for each row execute function public.items_measure_guard();

-- public_items: the 0138 definition with measure_min and measure_step appended at the end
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
  i.measure_min, i.measure_step
from public.items i
join public.businesses b on b.id = i.business_id
where public.business_is_visible(b) and i.visible and not i.draft and not i.hidden_by_admin and not i.removed_by_admin
  and public.item_is_listed(i.availability);

-- seller_product_types: the 0091 definition, a measured type also carries measure { unit, min, step }
create or replace function public.seller_product_types() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
begin
  perform public.assert_seller_active();   -- repo rule: every plpgsql seller_* function refuses a suspended seller (conversations.test.mjs)
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  return jsonb_build_object(
    'departments', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) order by d.sort, d.id) from public.departments d where d.active), '[]'::jsonb),
    'types', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name, 'kind', t.kind, 'departmentId', t.department_id, 'categoryIds', to_jsonb(t.category_ids),
                           'quantityMode', t.quantity_mode, 'axes', t.axes, 'specRows', t.spec_rows)
          || case when cardinality(t.restricted_to) > 0 then jsonb_build_object('restrictedTo', to_jsonb(t.restricted_to)) else '{}'::jsonb end
          || case when t.size_chart_id is not null then jsonb_build_object('sizeChartId', t.size_chart_id) else '{}'::jsonb end
          || case when t.quantity_mode = 'measure' and coalesce(nullif(t.extras ->> 'measureStep', '')::numeric, 0) > 0 then jsonb_build_object('measure', jsonb_strip_nulls(jsonb_build_object(
               'unit', t.extras -> 'measureUnit', 'step', (t.extras ->> 'measureStep')::numeric,
               'min', coalesce(nullif(t.extras ->> 'measureMin', '')::numeric, (t.extras ->> 'measureStep')::numeric)))) else '{}'::jsonb end
        order by t.name, t.id)
      from public.product_types t where t.active and public.shop_can_sell_type(v_biz, t.id)), '[]'::jsonb));
end $$;
revoke all on function public.seller_product_types() from public, anon;
grant execute on function public.seller_product_types() to authenticated, service_role;

do $$ begin
  if to_regprocedure('public.seller_save_item_pre_measure(uuid, jsonb)') is null then
    alter function public.seller_save_item(uuid, jsonb) rename to seller_save_item_pre_measure;
  end if;
end $$;
revoke all on function public.seller_save_item_pre_measure(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.seller_save_item_pre_measure(uuid, jsonb) to service_role;

create or replace function public.seller_save_item(p_id uuid, p_fields jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  v_has boolean := f ? 'measureMin' or f ? 'measureStep';
  v_min numeric;
  v_step numeric;
  v_id uuid;
begin
  perform public.assert_seller_active();
  if public.my_business_id() is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if v_has then
    if (jsonb_typeof(f -> 'measureMin') not in ('number', 'null') and f ? 'measureMin') or (jsonb_typeof(f -> 'measureStep') not in ('number', 'null') and f ? 'measureStep') then
      raise exception 'invalid_item_measure' using errcode = 'P0001';
    end if;
    v_min := (f ->> 'measureMin')::numeric;
    v_step := (f ->> 'measureStep')::numeric;
    f := f - 'measureMin' - 'measureStep';
  end if;
  v_id := public.seller_save_item_pre_measure(p_id, f);
  if v_has then
    update public.items set measure_min = v_min, measure_step = v_step
      where id = v_id and business_id = public.my_business_id() and (measure_min is distinct from v_min or measure_step is distinct from v_step);
  end if;
  return v_id;
end $$;
revoke all on function public.seller_save_item(uuid, jsonb) from public, anon;
grant execute on function public.seller_save_item(uuid, jsonb) to authenticated, service_role;
