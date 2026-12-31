-- 0228_works_with_photo.sql
-- "Works with": an optional picture of the other product, shown to buyers in place of the plug icon.
--   works_with.partner.image   the id of one of the item's own extra pictures (item_media kind 'extra', migration 0138). It is uploaded the same
--                              way as the Images and From the brand pictures, so no edge function changes and no new storage.
--   item_works_with_valid      allows that key, as a media id.
--   seller_set_item_page       refuses a picture that is not this item's own, and keeps the one in use (unused extra pictures are deleted).
--   public_items               gives the picture's path in works_with.partner.image (everything else is the 0183 definition).
--   admin_clear_item_works_with  also deletes the picture.
-- Needs: 0183. Run it BEFORE using the picture; items without one are unaffected either way.
-- Undo: re-run 0183_works_with.sql after: update public.items set works_with = works_with #- '{partner,image}' where works_with -> 'partner' ? 'image';
-- Re-runnable: every statement can be run twice.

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
      and not exists (select 1 from jsonb_object_keys(w -> 'partner') k where k <> all (array['name', 'required', 'image']))
      and jsonb_typeof(w -> 'partner' -> 'name') = 'string' and char_length(w -> 'partner' ->> 'name') between 1 and 60
      and jsonb_typeof(w -> 'partner' -> 'required') = 'boolean'
      and (not (w -> 'partner' ? 'image') or public.page_media_id_ok(w -> 'partner' -> 'image'))))
    and (not (w ? 'fits') or (
      jsonb_typeof(w -> 'fits') = 'array' and jsonb_array_length(w -> 'fits') <= 30
      and not exists (select 1 from jsonb_array_elements(w -> 'fits') f where jsonb_typeof(f) <> 'string' or char_length(f #>> '{}') not between 1 and 40)))
    and (w ? 'partner' or (w ? 'fits' and jsonb_typeof(w -> 'fits') = 'array' and jsonb_array_length(w -> 'fits') > 0))
  ), false)
$$;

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
    -- The other product's picture must be one of THIS item's extra pictures, so nobody can show another shop's file.
    if v_val -> 'partner' ? 'image' and not public.item_page_media_ok(p_id, v_val -> 'partner' -> 'image') then
      raise exception 'invalid_works_with' using errcode = 'P0001';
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
    union select v_item.works_with -> 'partner' ->> 'image'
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

-- public_items: the 0183 definition, the other product's picture given as a path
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
  -- The stored picture is a media id; buyers get its path, or no picture if it is gone.
  case
    when i.works_with -> 'partner' ->> 'image' is null then i.works_with
    else coalesce(
      (select jsonb_set(i.works_with, '{partner,image}', to_jsonb(m.path)) from public.item_media m
        where m.id::text = i.works_with -> 'partner' ->> 'image' and m.item_id = i.id and m.kind = 'extra'),
      i.works_with #- '{partner,image}')
  end as works_with
from public.items i
join public.businesses b on b.id = i.business_id
where public.business_is_visible(b) and i.visible and not i.draft and not i.hidden_by_admin and not i.removed_by_admin
  and public.item_is_listed(i.availability);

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
  -- Its picture goes too (the delete trigger queues the file).
  delete from public.item_media m where m.item_id = p_item and m.kind = 'extra' and m.id::text = it.works_with -> 'partner' ->> 'image';
  perform public.admin_audit_action('item.works_with_clear', 'item', p_item::text, jsonb_build_object('works_with', it.works_with), jsonb_build_object('works_with', null), v_reason, it.business_id);
  return jsonb_build_object('id', p_item, 'cleared', true);
end $$;
revoke all on function public.admin_clear_item_works_with(uuid, text) from public, anon;
grant execute on function public.admin_clear_item_works_with(uuid, text) to authenticated, service_role;
