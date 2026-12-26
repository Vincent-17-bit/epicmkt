-- 0222_official_stores.sql
-- "Official store": a shop that is the official seller of its brand. A product card shows a small "Official store" label for these shops.
-- A shop can be official for ALL of its products, or only for SOME brands (then only the products of those brands get the label).
-- Only an admin (owner or reviewer) can change the list; everybody can read it (it is shown on public cards). Removing a shop, or deleting
-- it, takes the label away. Nothing else about a shop changes.
--
--   official_stores            one row per shop for "all products" (brand is null), or one row per brand.
--   admin_official_stores_list()                              every official shop with its mode, brands and note (admins).
--   admin_set_official_store(business, all, brands[], note)   make a shop official, or change how: all = true, or a list of brands.
--   admin_remove_official_store(business)                     take the label away from the shop.

create table if not exists public.official_stores (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  brand text check (brand is null or char_length(brand) between 1 and 80),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create unique index if not exists official_stores_one_per_brand on public.official_stores (business_id, coalesce(lower(brand), ''));

alter table public.official_stores enable row level security;

drop policy if exists "read official stores" on public.official_stores;
create policy "read official stores" on public.official_stores for select to anon, authenticated using (true);

-- Writes go through the admin functions below (they check the role and write the audit log), not straight from the browser.
drop policy if exists "admin all official stores" on public.official_stores;
revoke insert, update, delete on public.official_stores from public, anon, authenticated;
grant select on public.official_stores to anon, authenticated;

create or replace function public.admin_official_stores_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('businessId', g.business_id, 'name', g.name, 'town', g.town, 'all', g."all", 'brands', g.brands,
                                         'note', g.note, 'since', g.since) order by lower(g.name))
      from (select s.business_id, b.name, b.town,
                   bool_or(s.brand is null) as "all",
                   coalesce(jsonb_agg(s.brand order by lower(s.brand)) filter (where s.brand is not null), '[]'::jsonb) as brands,
                   max(s.note) as note, min(s.created_at) as since
              from public.official_stores s join public.businesses b on b.id = s.business_id
             group by s.business_id, b.name, b.town) g), '[]'::jsonb);
end $$;

create or replace function public.admin_set_official_store(p_business uuid, p_all boolean, p_brands text[] default '{}', p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_brands text[];
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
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
  if not coalesce(p_all, false) and cardinality(v_brands) = 0 then raise exception 'nothing_selected' using errcode = 'P0001'; end if;

  select jsonb_build_object('all', coalesce(bool_or(brand is null), false), 'brands', coalesce(jsonb_agg(brand) filter (where brand is not null), '[]'::jsonb))
    into v_before from public.official_stores where business_id = p_business;
  delete from public.official_stores where business_id = p_business;
  if coalesce(p_all, false) then
    insert into public.official_stores (business_id, brand, note) values (p_business, null, v_note);
  else
    insert into public.official_stores (business_id, brand, note) select p_business, b, v_note from unnest(v_brands) b;
  end if;
  perform public.admin_audit_action('official_store.set', 'business', p_business::text,
    case when (v_before ->> 'all') is null or (v_before -> 'brands' = '[]'::jsonb and v_before ->> 'all' = 'false') then null else v_before end,
    jsonb_build_object('all', coalesce(p_all, false), 'brands', case when coalesce(p_all, false) then '[]'::jsonb else to_jsonb(v_brands) end), v_note, p_business);
end $$;

create or replace function public.admin_remove_official_store(p_business uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  if not public.has_role(array['owner', 'reviewer']) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.official_stores where business_id = p_business;
  get diagnostics v_n = row_count;
  if v_n > 0 then perform public.admin_audit_action('official_store.remove', 'business', p_business::text, null, null, null, p_business); end if;
end $$;

revoke all on function public.admin_official_stores_list(), public.admin_set_official_store(uuid, boolean, text[], text), public.admin_remove_official_store(uuid) from public, anon;
grant execute on function public.admin_official_stores_list(), public.admin_set_official_store(uuid, boolean, text[], text), public.admin_remove_official_store(uuid) to authenticated, service_role;
