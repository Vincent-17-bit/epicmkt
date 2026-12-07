-- 0183_works_with.sql
-- "Works with" and "Fits" on the item page (shared/src/item/worksWith.js holds the same rules for the apps):
--   1. items.works_with        null, or { label?, note?, partner?: { name, required }, result?, fits?: [text] }. Checked by item_works_with_valid
--                              (label 40, note 140, partner name 60, result 120, at most 30 fits of 40 characters, nothing else; a partner or a fit is needed).
--   2. seller_set_item_page    takes 'worksWith' (null clears it): 'invalid_works_with' when malformed, 'feature_off' (detail 'works_with') when the item's
--                              product type is not switched on. Returns 'worksWith' too.
--   3. public_items            the 0179 definition with works_with appended at the end. An item whose type is switched off later keeps showing it.
--   4. Product type setting    product_types.extras.worksWith = { enabled, partners: [text] (at most 12, 1 to 40 characters) }. The admin saves it with the
--                              existing admin_save_product_type (extras.worksWith); invalid shapes give 'invalid_works_with'. seller_product_types returns
--                              worksWith { partners } for a switched-on type.
--   5. admin_clear_item_works_with(p_item, p_reason)   moderation: empties the block of an item, with a reason (5+ characters), audited as 'item.works_with_clear'.
--   6. admin_catalog_query    the 0024 definition with has_works_with on every row.
--   7. Seed                    compatibility-driven types (smart home, phone, computer, printer, auto, TV) start switched on with suggested partners.
-- Undo: alter table public.items drop constraint if exists items_works_with_valid; drop function if exists public.item_works_with_valid(jsonb);
--       alter table public.items drop column if exists works_with; (after re-running the 0179 public_items and 0138 seller_set_item_page definitions).
-- Re-runnable: every statement can be run twice.

alter table public.items add column if not exists works_with jsonb;

create or replace function public.item_works_with_valid(w jsonb) returns boolean
language sql immutable parallel safe as $$
  select w is null or coalesce((
    jsonb_typeof(w) = 'object'
    and not exists (select 1 from jsonb_object_keys(w) k where k <> all (array['label', 'note', 'partner', 'result', 'fits']))
    and (not (w ? 'label') or (jsonb_typeof(w -> 'label') = 'string' and char_length(w ->> 'label') between 1 and 40))
    and (not (w ? 'note') or (jsonb_typeof(w -> 'note') = 'string' and char_length(w ->> 'note') between 1 and 140))
    and (not (w ? 'result') or (jsonb_typeof(w -> 'result') = 'string' and char_length(w ->> 'result') between 1 and 120))
    and (not (w ? 'partner') or (
      jsonb_typeof(w -> 'partner') = 'object'
      and not exists (select 1 from jsonb_object_keys(w -> 'partner') k where k <> all (array['name', 'required']))
      and jsonb_typeof(w -> 'partner' -> 'name') = 'string' and char_length(w -> 'partner' ->> 'name') between 1 and 60
      and jsonb_typeof(w -> 'partner' -> 'required') = 'boolean'))
    and (not (w ? 'fits') or (
      jsonb_typeof(w -> 'fits') = 'array' and jsonb_array_length(w -> 'fits') <= 30
      and not exists (select 1 from jsonb_array_elements(w -> 'fits') f where jsonb_typeof(f) <> 'string' or char_length(f #>> '{}') not between 1 and 40)))
    and (w ? 'partner' or (w ? 'fits' and jsonb_typeof(w -> 'fits') = 'array' and jsonb_array_length(w -> 'fits') > 0))
  ), false)
$$;

alter table public.items drop constraint if exists items_works_with_valid;
alter table public.items add constraint items_works_with_valid check (public.item_works_with_valid(works_with));

-- seller_set_item_page: the 0138 definition with 'worksWith' added
create or replace function public.seller_set_item_page(p_id uuid, p_page jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_item public.items;
  v_val jsonb;
  v_clean jsonb;
  e jsonb;
  v_removed integer := 0;
  v_allowed boolean;
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  select * into v_item from public.items i where i.id = p_id and i.business_id = v_biz and not i.removed_by_admin for update;
  if not found then raise exception 'item_not_found' using errcode = 'P0001'; end if;
  if p_page is null or jsonb_typeof(p_page) <> 'object' then raise exception 'invalid_page' using errcode = 'P0001'; end if;

  if p_page ? 'delivery' then
    v_val := case when jsonb_typeof(p_page -> 'delivery') = 'null' then null else p_page -> 'delivery' end;
    if not public.item_delivery_valid(v_val) then raise exception 'invalid_delivery' using errcode = 'P0001'; end if;
    -- Delivering is a plan feature for the shop (0124); an item cannot switch it on by itself. Pickup only is always allowed.
    if v_val ->> 'mode' = 'custom' and not public.plan_feature_on(v_biz, 'delivery') then
      raise exception 'feature_off' using errcode = 'P0001', detail = 'delivery';
    end if;
    update public.items set delivery = v_val where id = p_id;
  end if;

  if p_page ? 'notices' then
    v_val := case when jsonb_typeof(p_page -> 'notices') = 'null' then '[]'::jsonb else p_page -> 'notices' end;
    if not public.item_notices_valid(v_val) then raise exception 'invalid_notices' using errcode = 'P0001'; end if;
    update public.items set notices = v_val where id = p_id;
  end if;

  if p_page ? 'gallery' then
    v_val := case when jsonb_typeof(p_page -> 'gallery') = 'null' then '[]'::jsonb else p_page -> 'gallery' end;
    if not public.item_gallery_valid(v_val) then raise exception 'invalid_gallery' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements(v_val) x where not public.item_page_media_ok(p_id, x -> 'id')) then
      raise exception 'invalid_gallery' using errcode = 'P0001';
    end if;
    update public.items set gallery = v_val where id = p_id;
  end if;

  if p_page ? 'brand' then
    v_val := case when jsonb_typeof(p_page -> 'brand') = 'null' then null else p_page -> 'brand' end;
    if v_val is not null and coalesce(jsonb_typeof(v_val -> 'banner'), 'null') = 'null' and jsonb_array_length(coalesce(v_val -> 'cards', '[]'::jsonb)) = 0 then
      v_val := null;
    end if;
    if not public.item_brand_page_valid(v_val) then raise exception 'invalid_brand' using errcode = 'P0001'; end if;
    if v_val is not null and (
         (coalesce(jsonb_typeof(v_val -> 'banner'), 'null') <> 'null' and not public.item_page_media_ok(p_id, v_val -> 'banner'))
         or exists (select 1 from jsonb_array_elements(coalesce(v_val -> 'cards', '[]'::jsonb)) x where not public.item_page_media_ok(p_id, x -> 'id'))) then
      raise exception 'invalid_brand' using errcode = 'P0001';
    end if;
    update public.items set brand_page = v_val where id = p_id;
  end if;

  if p_page ? 'worksWith' then
    v_val := case when jsonb_typeof(p_page -> 'worksWith') = 'null' then null else p_page -> 'worksWith' end;
    if not public.item_works_with_valid(v_val) then raise exception 'invalid_works_with' using errcode = 'P0001'; end if;
    -- Clearing is always allowed. Setting needs a type the admin switched on (product_types.extras.worksWith.enabled).
    if v_val is not null then
      select coalesce(t.extras -> 'worksWith' ->> 'enabled', 'false') = 'true' into v_allowed from public.product_types t where t.id = v_item.product_type_id;
      if not coalesce(v_allowed, false) then raise exception 'feature_off' using errcode = 'P0001', detail = 'works_with'; end if;
    end if;
    update public.items set works_with = v_val where id = p_id;
  end if;

  if p_page ? 'includeMedia' then
    v_val := p_page -> 'includeMedia';
    v_clean := '[]'::jsonb;
    if jsonb_typeof(v_val) <> 'null' then
      if jsonb_typeof(v_val) <> 'array' or jsonb_array_length(v_val) > 50 then raise exception 'invalid_details' using errcode = 'P0001'; end if;
      for e in select x from jsonb_array_elements(v_val) as x loop
        if jsonb_typeof(e) = 'null' or (jsonb_typeof(e) = 'string' and btrim(e #>> '{}') = '') then
          v_clean := v_clean || 'null'::jsonb;
        elsif public.item_page_media_ok(p_id, e, true) then
          v_clean := v_clean || jsonb_build_array(e #>> '{}');
        else
          raise exception 'invalid_details' using errcode = 'P0001';
        end if;
      end loop;
    end if;
    if not exists (select 1 from jsonb_array_elements(v_clean) x where jsonb_typeof(x) = 'string') then v_clean := '[]'::jsonb; end if;
    update public.items set include_media = v_clean where id = p_id;
  end if;

  update public.items set updated_at = now() where id = p_id;
  select * into v_item from public.items where id = p_id;

  -- Extra pictures nothing points at any more (replaced, removed in the editor, or an upload whose save failed) are deleted.
  with refs as (
    select x.e #>> '{}' as id from jsonb_array_elements(v_item.include_media) as x(e) where jsonb_typeof(x.e) = 'string'
    union select x.e ->> 'id' from jsonb_array_elements(v_item.gallery) as x(e)
    union select v_item.brand_page ->> 'banner'
    union select x.e ->> 'id' from jsonb_array_elements(coalesce(v_item.brand_page -> 'cards', '[]'::jsonb)) as x(e)
  ), gone as (
    delete from public.item_media m
     where m.item_id = p_id and m.kind = 'extra' and m.id::text not in (select r.id from refs r where r.id is not null)
    returning 1
  )
  select count(*) into v_removed from gone;

  return jsonb_build_object('delivery', v_item.delivery, 'notices', v_item.notices, 'gallery', v_item.gallery, 'brand', v_item.brand_page,
    'includeMedia', v_item.include_media, 'worksWith', v_item.works_with, 'removed', v_removed);
end $$;
revoke all on function public.seller_set_item_page(uuid, jsonb) from public, anon;
grant execute on function public.seller_set_item_page(uuid, jsonb) to authenticated, service_role;

-- public_items: the 0179 definition with works_with appended at the end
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
  i.local_only, i.blocked_countries,
  i.works_with
from public.items i
join public.businesses b on b.id = i.business_id
where public.business_is_visible(b) and i.visible and not i.draft and not i.hidden_by_admin and not i.removed_by_admin
  and public.item_is_listed(i.availability);

-- seller_product_types: the 0175 definition, a switched-on type also carries worksWith { partners }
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
          || case when t.extras -> 'worksWith' ->> 'enabled' = 'true' then jsonb_build_object('worksWith', jsonb_build_object('partners',
               case when jsonb_typeof(t.extras -> 'worksWith' -> 'partners') = 'array' then t.extras -> 'worksWith' -> 'partners' else '[]'::jsonb end)) else '{}'::jsonb end
          || case when t.quantity_mode = 'measure' and coalesce(nullif(t.extras ->> 'measureStep', '')::numeric, 0) > 0 then jsonb_build_object('measure', jsonb_strip_nulls(jsonb_build_object(
               'unit', t.extras -> 'measureUnit', 'step', (t.extras ->> 'measureStep')::numeric,
               'min', coalesce(nullif(t.extras ->> 'measureMin', '')::numeric, (t.extras ->> 'measureStep')::numeric)))) else '{}'::jsonb end
        order by t.name, t.id)
      from public.product_types t where t.active and public.shop_can_sell_type(v_biz, t.id)), '[]'::jsonb));
end $$;
revoke all on function public.seller_product_types() from public, anon;
grant execute on function public.seller_product_types() to authenticated, service_role;

-- The admin type save (0171) carries extras.worksWith; product_type_body, admin_check_product_type and apply_product_type are the 0171 definitions with it added
create or replace function public.product_type_body(t public.product_types) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('name', t.name, 'kind', t.kind, 'departmentId', t.department_id, 'categoryIds', to_jsonb(coalesce(t.category_ids, '{}')),
    'restrictedTo', to_jsonb(coalesce(t.restricted_to, '{}')), 'quantityMode', t.quantity_mode, 'sizeChartId', t.size_chart_id, 'axes', t.axes, 'active', t.active,
    'extras', coalesce(jsonb_strip_nulls(jsonb_build_object('measureUnit', t.extras -> 'measureUnit', 'measureMin', t.extras -> 'measureMin',
      'measureStep', t.extras -> 'measureStep', 'priceRule', t.extras -> 'priceRule', 'worksWith', t.extras -> 'worksWith')), '{}'::jsonb))
$$;

create or replace function public.admin_check_product_type(p_id text, p_type jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_cur jsonb;
  v_name text := btrim(coalesce(p_type ->> 'name', ''));
  v_dept text := nullif(p_type ->> 'departmentId', '');
  v_cats text[];
  v_restricted text[];
  v_axes jsonb := coalesce(p_type -> 'axes', '[]'::jsonb);
  v_kind text;
  v_mode text;
  v_chart uuid;
  v_in jsonb;
  v_ex jsonb := '{}'::jsonb;
  v_unit text;
  v_rule text;
  v_min numeric;
  v_step numeric;
  v_ww jsonb;
begin
  if p_id is null or p_id !~ '^[a-z][a-z0-9-]{1,39}$' then raise exception 'invalid_type_id' using errcode = 'P0001'; end if;
  select public.product_type_body(t) into v_cur from public.product_types t where t.id = p_id;
  if v_name = '' or char_length(v_name) > 60 then raise exception 'invalid_type_name' using errcode = 'P0001'; end if;
  if v_dept is not null and not exists (select 1 from public.departments where id = v_dept) then raise exception 'invalid_department' using errcode = 'P0001'; end if;
  select coalesce(array_agg(distinct c order by c), '{}') into v_cats from jsonb_array_elements_text(coalesce(p_type -> 'categoryIds', '[]'::jsonb)) c;
  if exists (select 1 from unnest(v_cats) c where not exists (select 1 from public.categories k where k.id = c)) then raise exception 'invalid_categories' using errcode = 'P0001'; end if;
  if not public.product_type_axes_valid(v_axes) then raise exception 'invalid_axes' using errcode = 'P0001'; end if;

  v_kind := coalesce(nullif(p_type ->> 'kind', ''), v_cur ->> 'kind', 'good');
  if v_kind not in ('good', 'service', 'package') then raise exception 'invalid_kind' using errcode = 'P0001'; end if;
  v_mode := coalesce(nullif(p_type ->> 'quantityMode', ''), v_cur ->> 'quantityMode', 'units');
  if v_mode not in ('units', 'measure', 'none') then raise exception 'invalid_quantity_mode' using errcode = 'P0001'; end if;

  if p_type ? 'sizeChartId' then
    if jsonb_typeof(p_type -> 'sizeChartId') = 'null' or p_type ->> 'sizeChartId' = '' then v_chart := null;
    elsif p_type ->> 'sizeChartId' !~ '^[0-9a-f-]{36}$' or not exists (select 1 from public.size_charts where id = (p_type ->> 'sizeChartId')::uuid) then
      raise exception 'invalid_size_chart' using errcode = 'P0001';
    else v_chart := (p_type ->> 'sizeChartId')::uuid; end if;
  else
    v_chart := nullif(v_cur ->> 'sizeChartId', '')::uuid;
  end if;

  if p_type ? 'restrictedTo' then
    if jsonb_typeof(p_type -> 'restrictedTo') <> 'array' then raise exception 'invalid_restricted_to' using errcode = 'P0001'; end if;
    select coalesce(array_agg(distinct c order by c), '{}') into v_restricted from jsonb_array_elements_text(p_type -> 'restrictedTo') c;
    if exists (select 1 from unnest(v_restricted) c where c = '' or not exists (select 1 from public.categories k where k.id = c)) then
      raise exception 'invalid_restricted_to' using errcode = 'P0001';
    end if;
  else
    select coalesce(array_agg(c), '{}') into v_restricted from jsonb_array_elements_text(coalesce(v_cur -> 'restrictedTo', '[]'::jsonb)) c;
  end if;

  if p_type ? 'extras' then
    if jsonb_typeof(p_type -> 'extras') <> 'object' then raise exception 'invalid_extras' using errcode = 'P0001'; end if;
    v_in := p_type -> 'extras';
  else
    v_in := coalesce(v_cur -> 'extras', '{}'::jsonb);
  end if;
  v_rule := nullif(v_in ->> 'priceRule', '');
  if v_rule is not null then
    if v_rule <> all (array['per-duration', 'per-distance', 'per-visit', 'per-job', 'quantity-packs', 'tiers-by-pages', 'per-model', 'per-guest']) then
      raise exception 'invalid_price_rule' using errcode = 'P0001';
    end if;
    v_ex := v_ex || jsonb_build_object('priceRule', v_rule);
  end if;
  if v_mode = 'measure' and (v_in ? 'measureUnit' or v_in ? 'measureMin' or v_in ? 'measureStep') then
    v_unit := v_in ->> 'measureUnit';
    if v_unit is null or v_unit <> all (array['kg', 'L', 'm', 'km', 'tonne', 'night', 'month', 'session']) then raise exception 'invalid_measure_unit' using errcode = 'P0001'; end if;
    if jsonb_typeof(v_in -> 'measureMin') is distinct from 'number' or jsonb_typeof(v_in -> 'measureStep') is distinct from 'number' then
      raise exception 'invalid_measure_step' using errcode = 'P0001';
    end if;
    v_min := (v_in ->> 'measureMin')::numeric;
    v_step := (v_in ->> 'measureStep')::numeric;
    if v_min <= 0 or v_step <= 0 or v_min > 100000 or v_step > v_min or abs(round(v_min / v_step) - v_min / v_step) > 0.000001 then
      raise exception 'invalid_measure_step' using errcode = 'P0001';
    end if;
    v_ex := v_ex || jsonb_build_object('measureUnit', v_unit, 'measureMin', v_min, 'measureStep', v_step);
  end if;

  if v_in ? 'worksWith' and jsonb_typeof(v_in -> 'worksWith') <> 'null' then
    v_ww := v_in -> 'worksWith';
    if jsonb_typeof(v_ww) <> 'object' or exists (select 1 from jsonb_object_keys(v_ww) k where k <> all (array['enabled', 'partners']))
       or jsonb_typeof(v_ww -> 'enabled') is distinct from 'boolean'
       or (v_ww ? 'partners' and (jsonb_typeof(v_ww -> 'partners') <> 'array' or jsonb_array_length(v_ww -> 'partners') > 12
           or exists (select 1 from jsonb_array_elements(v_ww -> 'partners') p where jsonb_typeof(p) <> 'string' or char_length(btrim(p #>> '{}')) not between 1 and 40))) then
      raise exception 'invalid_works_with' using errcode = 'P0001';
    end if;
    v_ex := v_ex || jsonb_build_object('worksWith', jsonb_build_object('enabled', (v_ww ->> 'enabled')::boolean,
      'partners', coalesce((select jsonb_agg(distinct btrim(p #>> '{}')) from jsonb_array_elements(coalesce(v_ww -> 'partners', '[]'::jsonb)) p), '[]'::jsonb)));
  end if;

  return jsonb_build_object('name', v_name, 'kind', v_kind, 'departmentId', v_dept, 'categoryIds', to_jsonb(v_cats), 'restrictedTo', to_jsonb(v_restricted),
    'quantityMode', v_mode, 'sizeChartId', v_chart, 'axes', v_axes, 'active', coalesce((p_type ->> 'active')::boolean, (v_cur ->> 'active')::boolean, true),
    'extras', v_ex);
end $$;

create or replace function public.apply_product_type(p_id text, p_body jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cats text[] := array(select jsonb_array_elements_text(p_body -> 'categoryIds'));
  v_restricted text[] := array(select jsonb_array_elements_text(p_body -> 'restrictedTo'));
  v_extras jsonb := coalesce(p_body -> 'extras', '{}'::jsonb);
begin
  insert into public.product_types (id, slug, name, kind, department_id, category_ids, restricted_to, quantity_mode, size_chart_id, axes, active, extras)
  values (p_id, p_id, p_body ->> 'name', p_body ->> 'kind', p_body ->> 'departmentId', v_cats, v_restricted, p_body ->> 'quantityMode',
    nullif(p_body ->> 'sizeChartId', '')::uuid, p_body -> 'axes', (p_body ->> 'active')::boolean, v_extras)
  on conflict (id) do update set name = excluded.name, kind = excluded.kind, department_id = excluded.department_id, category_ids = excluded.category_ids,
    restricted_to = excluded.restricted_to, quantity_mode = excluded.quantity_mode, size_chart_id = excluded.size_chart_id, axes = excluded.axes, active = excluded.active,
    extras = (coalesce(public.product_types.extras, '{}'::jsonb) - 'measureUnit' - 'measureMin' - 'measureStep' - 'priceRule' - 'worksWith') || v_extras;
end $$;

-- admin_clear_item_works_with: moderation of one item's block
create or replace function public.admin_clear_item_works_with(p_item uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  it public.items;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.has_role(array['owner', 'reviewer', 'support']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_reason is null or char_length(v_reason) < 5 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  select * into it from public.items where id = p_item for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if it.works_with is null then return jsonb_build_object('id', p_item, 'cleared', false); end if;
  update public.items set works_with = null, updated_at = now() where id = p_item;
  perform public.admin_audit_action('item.works_with_clear', 'item', p_item::text, jsonb_build_object('works_with', it.works_with), jsonb_build_object('works_with', null), v_reason, it.business_id);
  return jsonb_build_object('id', p_item, 'cleared', true);
end $$;
revoke all on function public.admin_clear_item_works_with(uuid, text) from public, anon;
grant execute on function public.admin_clear_item_works_with(uuid, text) to authenticated, service_role;

-- admin_catalog_query: the 0024 definition, each row also says has_works_with
create or replace function public.admin_catalog_query(
  p_search text default null, p_state text default 'all', p_category text default null,
  p_limit integer default 50, p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_category text := nullif(btrim(coalesce(p_category, '')), '');
  v_total bigint;
  v_rows jsonb;
begin
  if not public.has_role(array['owner', 'reviewer', 'support']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(p_state, 'all') not in ('all', 'visible', 'hidden', 'flagged', 'draft') then raise exception 'invalid_state'; end if;

  select count(*) into v_total
    from public.items i join public.businesses b on b.id = i.business_id
   where (v_search is null or i.name ilike '%' || v_search || '%' or b.name ilike '%' || v_search || '%')
     and (v_category is null or b.category_id = v_category)
     and case coalesce(p_state, 'all')
           when 'hidden'  then i.hidden_by_admin
           when 'draft'   then i.draft
           when 'visible' then i.visible and not i.draft and not i.hidden_by_admin
           when 'flagged' then exists (select 1 from public.flags f where f.item_id = i.id and f.status <> 'resolved')
                            or exists (select 1 from public.reports r where r.item_id = i.id and r.status = 'open')
           else true end;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) into v_rows from (
    select i.id, i.name, i.section, i.price, i.price_type, i.sale_price, i.availability, i.visible, i.draft,
           i.hidden_by_admin, i.admin_hide_reason, i.created_at,
           b.id as business_id, b.name as business_name, b.category_id,
           (select count(*) from public.flags f where f.item_id = i.id and f.status <> 'resolved') as open_flags,
           (select count(*) from public.reports r where r.item_id = i.id and r.status = 'open') as open_reports,
           (i.works_with is not null) as has_works_with
      from public.items i join public.businesses b on b.id = i.business_id
     where (v_search is null or i.name ilike '%' || v_search || '%' or b.name ilike '%' || v_search || '%')
       and (v_category is null or b.category_id = v_category)
       and case coalesce(p_state, 'all')
             when 'hidden'  then i.hidden_by_admin
             when 'draft'   then i.draft
             when 'visible' then i.visible and not i.draft and not i.hidden_by_admin
             when 'flagged' then exists (select 1 from public.flags f where f.item_id = i.id and f.status <> 'resolved')
                              or exists (select 1 from public.reports r where r.item_id = i.id and r.status = 'open')
             else true end
     order by i.created_at desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)
  ) x;
  return jsonb_build_object('rows', v_rows, 'total', v_total);
end $$;

-- Seed: compatibility-driven types start switched on; a type an admin already set is left alone
update public.product_types set extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object('worksWith', '{"enabled": true, "partners": ["Alexa device", "Google Home", "Apple HomeKit"]}'::jsonb)
 where id in ('speaker-soundbar', 'led-bulb', 'led-strip', 'light-fitting', 'cctv-camera-kit', 'extension-multi-plug', 'router-extender') and not (coalesce(extras, '{}'::jsonb) ? 'worksWith');
update public.product_types set extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object('worksWith', '{"enabled": true, "partners": ["iPhone", "Samsung Galaxy", "Android phone", "USB-C device"]}'::jsonb)
 where id in ('phone', 'phone-case', 'screen-protector', 'phone-charger', 'power-bank', 'cable', 'earphones-headphones') and not (coalesce(extras, '{}'::jsonb) ? 'worksWith');
update public.product_types set extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object('worksWith', '{"enabled": true, "partners": ["Windows laptop", "MacBook", "Android tablet", "iPad"]}'::jsonb)
 where id in ('laptop', 'tablet', 'laptop-charger', 'mouse-keyboard', 'memory-card', 'adapter-converter', 'power-adapter', 'travel-adapter') and not (coalesce(extras, '{}'::jsonb) ? 'worksWith');
update public.product_types set extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object('worksWith', '{"enabled": true, "partners": ["HP printer", "Epson printer", "Canon printer", "Brother printer"]}'::jsonb)
 where id in ('printer', 'ink-toner') and not (coalesce(extras, '{}'::jsonb) ? 'worksWith');
update public.product_types set extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object('worksWith', '{"enabled": true, "partners": ["Car make and model", "Motorbike model"]}'::jsonb)
 where id in ('car-battery', 'spare-part', 'used-spare-part', 'tyre', 'wiper-blade', 'car-accessories-care') and not (coalesce(extras, '{}'::jsonb) ? 'worksWith');
update public.product_types set extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object('worksWith', '{"enabled": true, "partners": ["Smart TV", "Soundbar", "Streaming stick"]}'::jsonb)
 where id in ('tv') and not (coalesce(extras, '{}'::jsonb) ? 'worksWith');

-- One type for strip and neon lights
update public.product_types set name = 'LED strip & neon light' where id = 'led-strip' and name = 'LED strip light';
update public.product_type_versions set body = jsonb_set(body, '{name}', '"LED strip & neon light"'::jsonb) where type_id = 'led-strip' and body->>'name' = 'LED strip light';
