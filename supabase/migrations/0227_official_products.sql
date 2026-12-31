-- 0227_official_products.sql
-- "Official store" can now be chosen product by product, not only for a whole shop or by brand.
--
--   official_stores.item_id            one row per chosen product (brand and item_id both null still means "all products").
--   official_item_ids (view)           the public products that carry the label because they were chosen or their brand was. The client reads
--                                      it, so the label also shows on cards that do not carry a brand (search results, home rows).
--   admin_set_official_store(..., p_items)   also takes the chosen products.
--   admin_business_items               now returns each product's brand, so the admin can choose by brand.

alter table public.official_stores add column if not exists item_id uuid references public.items (id) on delete cascade;
alter table public.official_stores drop constraint if exists official_stores_brand_or_item;
alter table public.official_stores add constraint official_stores_brand_or_item check (brand is null or item_id is null);
drop index if exists public.official_stores_one_per_brand;
create unique index if not exists official_stores_one_per_choice
  on public.official_stores (business_id, coalesce(lower(brand), ''), coalesce(item_id, '00000000-0000-0000-0000-000000000000'::uuid));

create or replace view public.official_item_ids as
  select distinct s.business_id, i.id as item_id
    from public.official_stores s
    join public.public_items i on i.business_id = s.business_id and (i.id = s.item_id or lower(btrim(i.brand)) = lower(s.brand));
revoke all on public.official_item_ids from public, anon, authenticated;
grant select on public.official_item_ids to anon, authenticated, service_role;

drop function if exists public.admin_set_official_store(uuid, boolean, text[], text);

create or replace function public.admin_official_stores_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('businessId', g.business_id, 'name', g.name, 'town', g.town, 'all', g."all", 'brands', g.brands, 'items', g.items,
                                         'note', g.note, 'since', g.since) order by lower(g.name))
      from (select s.business_id, b.name, b.town,
                   bool_or(s.brand is null and s.item_id is null) as "all",
                   coalesce(jsonb_agg(s.brand order by lower(s.brand)) filter (where s.brand is not null), '[]'::jsonb) as brands,
                   coalesce(jsonb_agg(s.item_id) filter (where s.item_id is not null), '[]'::jsonb) as items,
                   max(s.note) as note, min(s.created_at) as since
              from public.official_stores s join public.businesses b on b.id = s.business_id
             group by s.business_id, b.name, b.town) g), '[]'::jsonb);
end $$;

create or replace function public.admin_set_official_store(p_business uuid, p_all boolean, p_brands text[] default '{}', p_note text default null, p_items uuid[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare
  v_brands text[];
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_items uuid[];
  v_before jsonb;
begin
  if not public.has_role(array['owner', 'reviewer']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.businesses where id = p_business) then raise exception 'business_not_found' using errcode = 'P0001'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'invalid_note' using errcode = 'P0001'; end if;
  -- One entry per brand, spaces trimmed, same brand in any letter case counted once.
  select coalesce(array_agg(b order by lower(b)), '{}') into v_brands
    from (select distinct on (lower(btrim(x))) btrim(x) as b from unnest(coalesce(p_brands, '{}')) x where btrim(x) <> '' order by lower(btrim(x))) d;
  if exists (select 1 from unnest(v_brands) b where char_length(b) > 80) then raise exception 'invalid_brand' using errcode = 'P0001'; end if;
  if cardinality(v_brands) > 40 then raise exception 'too_many_brands' using errcode = 'P0001'; end if;
  -- Only products of this shop.
  select coalesce(array_agg(id), '{}') into v_items from public.items where business_id = p_business and id = any (coalesce(p_items, '{}'));
  if cardinality(v_items) <> (select count(distinct x) from unnest(coalesce(p_items, '{}')) x) then raise exception 'invalid_item' using errcode = 'P0001'; end if;
  if cardinality(v_items) > 500 then raise exception 'too_many_items' using errcode = 'P0001'; end if;
  if not coalesce(p_all, false) and cardinality(v_brands) = 0 and cardinality(v_items) = 0 then raise exception 'nothing_selected' using errcode = 'P0001'; end if;

  select jsonb_build_object('all', coalesce(bool_or(brand is null and item_id is null), false), 'brands', coalesce(jsonb_agg(brand) filter (where brand is not null), '[]'::jsonb),
                            'items', count(item_id))
    into v_before from public.official_stores where business_id = p_business;
  delete from public.official_stores where business_id = p_business;
  if coalesce(p_all, false) then
    insert into public.official_stores (business_id, brand, note) values (p_business, null, v_note);
  else
    insert into public.official_stores (business_id, brand, note) select p_business, b, v_note from unnest(v_brands) b;
    insert into public.official_stores (business_id, item_id, note) select p_business, x, v_note from unnest(v_items) x;
  end if;
  perform public.admin_audit_action('official_store.set', 'business', p_business::text,
    case when v_before ->> 'all' = 'false' and v_before -> 'brands' = '[]'::jsonb and v_before ->> 'items' = '0' then null else v_before end,
    jsonb_build_object('all', coalesce(p_all, false), 'brands', case when coalesce(p_all, false) then '[]'::jsonb else to_jsonb(v_brands) end,
                       'items', case when coalesce(p_all, false) then 0 else cardinality(v_items) end), v_note, p_business);
end $$;

revoke all on function public.admin_official_stores_list(), public.admin_set_official_store(uuid, boolean, text[], text, uuid[]) from public, anon;
grant execute on function public.admin_official_stores_list(), public.admin_set_official_store(uuid, boolean, text[], text, uuid[]) to authenticated, service_role;

create or replace function public.admin_business_items(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(array['owner', 'reviewer', 'support']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.businesses where id = p_id) then raise exception 'not_found'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc)
    from (
      select i.id, i.name, i.brand, i.section, i.price, i.price_type, i.sale_price, i.availability, i.visible, i.draft,
             i.hidden_by_admin, i.admin_hide_reason, i.created_at
      from public.items i where i.business_id = p_id
      order by i.created_at desc limit 500
    ) x
  ), '[]'::jsonb);
end $$;
