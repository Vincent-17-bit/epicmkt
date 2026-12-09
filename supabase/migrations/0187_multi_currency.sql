-- 0187: a shop prices in ONE currency (KES or USD), and a visitor can see every price in another.
--
-- Money is stored in units of the shop's currency: shillings for KES, cents for USD (a USD price of $49.99 is 4999). The same
-- columns work for every currency (cents are whole numbers, and KES keeps its own cents as 0162 allows), and every existing KES row stays exactly as it is.
-- The shop's currency says how to read them. Nothing else about a price column changes.
--
--   1. public.currencies       the currencies a shop may use, with their storage scale. Adding UGX or TZS later is one row here (and
--                              one entry in shared/src/money/currencies.js), not a new migration.
--   2. businesses.currency     which one this shop uses (KES unless set), and businesses.country (where it is based).
--      a guard                 the currency cannot change once the shop has priced anything: every amount would silently change meaning.
--      seller_set_currency()   how a seller chooses it (before listing anything).
--   3. public.currency_rates   exchange rates against USD, with history. Written only by store_currency_rates() (service role), which
--                              refuses a rate that jumps more than 15% from the last one unless forced. Read through get_currency_rates():
--                              one small snapshot, the same for every visitor, whose age is that of its OLDEST rate.
--   4. fx_rate / fx_estimate_major
--                              the same estimate the browser shows (shared/src/money/estimate.js): converted with a 1% cushion and rounded
--                              UP to a friendly step, so a price filter or sort in SQL agrees with the price on the card. A rate older
--                              than 72 hours is not used (null), exactly like the browser.
--   5. The public views and browse/search functions carry `currency` (and `country`), so a visitor's page knows what each price is in.
--      search_businesses and search_facets take p_price_currency: the currency the visitor's Min/Max boxes and price sort are in.
--
-- Additive except where a function's signature had to grow or its result gain a column (dropped and recreated below, with the same grants).
-- Safe to run again.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Currencies
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.currencies (
  code text primary key check (code ~ '^[A-Z]{3}$'),
  name text not null,
  scale integer not null check (scale in (1, 10, 100, 1000)),   -- stored units per 1 major unit
  min_step numeric not null check (min_step > 0),               -- the smallest step an estimate in this currency is rounded to
  enabled boolean not null default true
);
insert into public.currencies (code, name, scale, min_step) values
  ('KES', 'Kenyan shilling', 1, 1),
  ('USD', 'US dollar', 100, 0.01)
on conflict (code) do nothing;
alter table public.currencies enable row level security;
drop policy if exists "public read currencies" on public.currencies;
create policy "public read currencies" on public.currencies for select to anon, authenticated using (true);
drop policy if exists "admin all currencies" on public.currencies;
create policy "admin all currencies" on public.currencies for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.currencies to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. A shop's currency and country
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.businesses
  add column if not exists currency text not null default 'KES' references public.currencies (code),
  add column if not exists country text not null default 'KE';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_country_ck') then
    alter table public.businesses add constraint businesses_country_ck check (country ~ '^[A-Z]{2}$');
  end if;
end $$;

-- Once a shop has priced anything the currency is fixed: 4999 means $49.99 in one currency and KES 4,999 in the other.
create or replace function public.businesses_currency_guard() returns trigger language plpgsql as $$
begin
  if new.currency is distinct from old.currency and (
       exists (select 1 from public.items where business_id = old.id)
    or exists (select 1 from public.offers where business_id = old.id)
    or exists (select 1 from public.flash_sales where business_id = old.id)
  ) then
    raise exception 'currency_locked' using errcode = 'P0001',
      detail = 'This shop already has prices. Its currency cannot change.';
  end if;
  return new;
end $$;
drop trigger if exists businesses_currency_guard on public.businesses;
create trigger businesses_currency_guard before update of currency on public.businesses
  for each row execute function public.businesses_currency_guard();

create or replace function public.seller_set_currency(p_currency text, p_country text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := public.my_business_id();
  v_cur text := upper(btrim(coalesce(p_currency, '')));
  v_cc text := nullif(upper(btrim(coalesce(p_country, ''))), '');
  v_row public.businesses;
begin
  if v_id is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  perform public.assert_seller_active();
  if not exists (select 1 from public.currencies where code = v_cur and enabled) then
    raise exception 'invalid_currency' using errcode = '22023';
  end if;
  if v_cc is not null and v_cc !~ '^[A-Z]{2}$' then raise exception 'invalid_country' using errcode = '22023'; end if;
  update public.businesses set currency = v_cur, country = coalesce(v_cc, country) where id = v_id returning * into v_row;
  perform public.write_audit(v_id, 'currency_changed', 'business', v_id::text, jsonb_build_object('currency', v_cur, 'country', v_row.country));
  return jsonb_build_object('currency', v_row.currency, 'country', v_row.country);
end $$;
revoke all on function public.seller_set_currency(text, text) from public, anon;
grant execute on function public.seller_set_currency(text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Exchange rates
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.currency_rates (
  base text not null default 'USD' references public.currencies (code),
  quote text not null references public.currencies (code),
  rate numeric not null check (rate > 0),        -- units of `quote` per 1 `base`
  source text not null,
  fetched_at timestamptz not null default now(),
  primary key (base, quote, fetched_at),
  check (base <> quote)
);
create index if not exists currency_rates_latest on public.currency_rates (base, quote, fetched_at desc);
alter table public.currency_rates enable row level security;
drop policy if exists "admin all currency_rates" on public.currency_rates;
create policy "admin all currency_rates" on public.currency_rates for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.currency_rates from anon, authenticated;
grant select, insert, delete on public.currency_rates to service_role;

-- Latest rate of a currency against USD, or null when there is none or it is older than 72 hours (the browser's limit too).
create or replace function public.fx_rate(p_code text) returns numeric
language sql stable security definer set search_path = public as $$
  select case when upper(p_code) = 'USD' then 1::numeric else (
    select r.rate from public.currency_rates r
    where r.base = 'USD' and r.quote = upper(p_code) and r.fetched_at > now() - interval '72 hours'
    order by r.fetched_at desc limit 1
  ) end
$$;

-- The one snapshot every visitor reads: { base, rates: { USD: 1, KES: 129.2 }, fetchedAt, source }. fetchedAt is the age of the OLDEST
-- rate in it, so the snapshot is never fresher than its stalest number. null when there are no rates at all.
create or replace function public.get_currency_rates() returns jsonb
language sql stable security definer set search_path = public as $$
  with latest as (
    select distinct on (r.quote) r.quote, r.rate, r.fetched_at, r.source
    from public.currency_rates r join public.currencies c on c.code = r.quote and c.enabled
    where r.base = 'USD'
    order by r.quote, r.fetched_at desc
  )
  select case when count(*) = 0 then null else jsonb_build_object(
    'base', 'USD',
    'rates', jsonb_object_agg(quote, rate) || jsonb_build_object('USD', 1),
    'fetchedAt', min(fetched_at),
    'source', string_agg(distinct source, ',')
  ) end
  from latest
$$;
revoke all on function public.get_currency_rates() from public;
grant execute on function public.get_currency_rates() to anon, authenticated, service_role;

-- Store a batch of rates against USD ({ "KES": 129.2 }). A rate that is not a positive number, or for a currency that is not enabled, or
-- that moves more than 15% from the last stored one (a provider glitch is far likelier than a real 15% move overnight), is refused and
-- reported, never stored; p_force stores it anyway (an operator who has checked). Returns { stored: {...}, rejected: { KES: "reason" } }.
create or replace function public.store_currency_rates(p_rates jsonb, p_source text, p_force boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_quote text;
  v_rate numeric;
  v_last numeric;
  v_stored jsonb := '{}'::jsonb;
  v_rejected jsonb := '{}'::jsonb;
begin
  if p_rates is null or jsonb_typeof(p_rates) <> 'object' then raise exception 'invalid_rates' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_source, '')), '') is null then raise exception 'invalid_source' using errcode = '22023'; end if;
  for r in select key, value from jsonb_each_text(p_rates) loop
    v_quote := upper(btrim(r.key));
    if v_quote = 'USD' then continue; end if;
    if not exists (select 1 from public.currencies where code = v_quote and enabled) then
      v_rejected := v_rejected || jsonb_build_object(v_quote, 'unsupported'); continue;
    end if;
    begin
      v_rate := r.value::numeric;
    exception when others then
      v_rejected := v_rejected || jsonb_build_object(v_quote, 'not_a_number'); continue;
    end;
    if v_rate is null or v_rate <> v_rate or v_rate <= 0 or v_rate > 1e9 then
      v_rejected := v_rejected || jsonb_build_object(v_quote, 'invalid'); continue;
    end if;
    select x.rate into v_last from public.currency_rates x where x.base = 'USD' and x.quote = v_quote order by x.fetched_at desc limit 1;
    if v_last is not null and not coalesce(p_force, false) and abs(v_rate / v_last - 1) > 0.15 then
      v_rejected := v_rejected || jsonb_build_object(v_quote, 'jump'); continue;
    end if;
    insert into public.currency_rates (base, quote, rate, source) values ('USD', v_quote, round(v_rate, 8), btrim(p_source));
    v_stored := v_stored || jsonb_build_object(v_quote, round(v_rate, 8));
  end loop;
  -- History is kept for 180 days, but the latest rate of each currency is never deleted.
  delete from public.currency_rates o
  where o.fetched_at < now() - interval '180 days'
    and exists (select 1 from public.currency_rates n where n.base = o.base and n.quote = o.quote and n.fetched_at > o.fetched_at);
  return jsonb_build_object('stored', v_stored, 'rejected', v_rejected);
end $$;
revoke all on function public.store_currency_rates(jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.store_currency_rates(jsonb, text, boolean) to service_role;

-- For the admin health page: how old the rates are. state is fresh (<= 36 h), stale (<= 72 h), expired or none: the same words and limits as
-- shared/src/money/rates.js.
create or replace function public.admin_currency_rates() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_snap jsonb := public.get_currency_rates(); v_age numeric;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if v_snap is null then return jsonb_build_object('state', 'none', 'ageHours', null, 'rates', null); end if;
  v_age := extract(epoch from (now() - (v_snap ->> 'fetchedAt')::timestamptz)) / 3600.0;
  return jsonb_build_object(
    'state', case when v_age <= 36 then 'fresh' when v_age <= 72 then 'stale' else 'expired' end,
    'ageHours', round(v_age, 1), 'rates', v_snap -> 'rates', 'source', v_snap -> 'source');
end $$;
revoke all on function public.admin_currency_rates() from public, anon;
grant execute on function public.admin_currency_rates() to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. The estimate, in SQL: the same figure the card shows
-- ---------------------------------------------------------------------------------------------------------------------
-- p_amount is in stored units of p_from. Returns the price in MAJOR units of p_to (what a visitor types in a Min or Max box):
--   same currency -> the exact price; different -> an estimate (1% cushion, rounded UP to the largest of 1, 5, 10, 50 ... that is at most
--   2% of the value and not below the currency's smallest step), never below one stored unit; null when no usable rate.
-- shared/src/money/estimate.js is the reference, and supabase/tests/currency.test.mjs checks the two agree.
create or replace function public.fx_estimate_major(p_amount numeric, p_from text, p_to text) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  v_from text := upper(coalesce(p_from, 'KES'));
  v_to text := upper(coalesce(p_to, 'KES'));
  v_sf integer; v_st integer; v_min numeric;
  v_rf numeric; v_rt numeric;
  v_exact numeric; v_val numeric; v_cap numeric; v_step numeric; v_s numeric;
  v_e integer;
begin
  if p_amount is null then return null; end if;
  select scale into v_sf from public.currencies where code = v_from;
  select scale, min_step into v_st, v_min from public.currencies where code = v_to;
  if v_sf is null or v_st is null then return null; end if;
  if v_from = v_to then return p_amount / v_sf; end if;
  v_rf := public.fx_rate(v_from);
  v_rt := public.fx_rate(v_to);
  if v_rf is null or v_rt is null then return null; end if;
  v_exact := (p_amount / v_sf) * (v_rt / v_rf);
  if v_exact <= 0 then return 0; end if;
  v_val := v_exact * 1.01;
  v_cap := v_val * 0.02;
  v_step := v_min;
  for v_e in -2..9 loop
    v_s := power(10::numeric, v_e);
    if v_s >= v_min and v_s <= v_cap then v_step := v_s; end if;
    v_s := 5 * power(10::numeric, v_e);
    if v_s >= v_min and v_s <= v_cap then v_step := v_s; end if;
  end loop;
  return greatest(ceil(round(v_val / v_step, 9)) * v_step, 1::numeric / v_st);
end $$;
revoke all on function public.fx_estimate_major(numeric, text, text) from public, anon, authenticated;
grant execute on function public.fx_estimate_major(numeric, text, text) to service_role;
revoke all on function public.fx_rate(text) from public, anon, authenticated;
grant execute on function public.fx_rate(text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. The public views carry the shop's currency and country (appended: a view may only gain columns at the end)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace view public.public_businesses with (security_barrier=true) as
 SELECT id,
    slug,
    name,
    category_id,
    plan_key,
    verification_level,
    tagline,
    description,
    phone,
    whatsapp,
    socials,
    amenities,
    payment_methods,
    delivery_area,
    county,
    town,
    address,
    lat,
    lng,
    logo_path,
    cover_path,
    tags,
    hours,
    created_at,
    public_exceptions(exceptions, timezone) AS exceptions,
    ( SELECT count(*)::integer AS count
           FROM items i
          WHERE i.business_id = b.id AND i.visible AND NOT i.draft AND NOT i.hidden_by_admin AND NOT i.removed_by_admin AND item_is_listed(i.availability)) AS product_count,
    timezone,
    jsonb_strip_nulls(jsonb_build_object('whatsapp_greeting', profile ->> 'whatsapp_greeting'::text, 'show_closes_chip',
        CASE
            WHEN profile ? 'show_closes_chip'::text THEN (profile ->> 'show_closes_chip'::text)::boolean
            ELSE NULL::boolean
        END, 'partial_closure_message',
        CASE
            WHEN (EXISTS ( SELECT 1
               FROM items i
              WHERE i.business_id = b.id AND i.visible AND NOT i.draft AND NOT i.hidden_by_admin AND NOT i.removed_by_admin AND NOT item_is_listed(i.availability))) THEN profile ->> 'partial_closure_message'::text
            ELSE NULL::text
        END)) AS shop_settings,
    business_delivery(b.*) AS delivery,
    b.currency AS currency,
    b.country AS country
   FROM businesses b
  WHERE business_is_visible(b.*);

create or replace view public.public_items with (security_barrier=true) as
 SELECT i.id,
    i.business_id,
    i.name,
    i.description,
    i.section,
    i.price,
    i.price_max,
    i.price_type,
    i.unit,
    i.availability,
    i.sort,
    i.created_at,
    COALESCE(( SELECT jsonb_agg(m.path ORDER BY m.sort, m.created_at, m.id) AS jsonb_agg
           FROM item_media m
          WHERE m.item_id = i.id AND m.kind = 'image'::text), '[]'::jsonb) AS image_paths,
    COALESCE(( SELECT jsonb_agg(m.path ORDER BY m.sort, m.created_at, m.id) AS jsonb_agg
           FROM item_media m
          WHERE m.item_id = i.id AND m.kind = 'video'::text), '[]'::jsonb) AS video_paths,
        CASE
            WHEN i.track_stock AND i.show_stock_count AND i.availability = 'limited_stock'::text AND i.stock_count > 0 THEN i.stock_count
            ELSE NULL::integer
        END AS stock_left,
    i.brand,
    i.short_description,
    i.highlights,
    i.specs,
    i.includes,
    i.terms,
    i.pack_size,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path, 'kind', m.kind, 'duration', m.duration_sec, 'role', m.role, 'optionIds', to_jsonb(ARRAY( SELECT u.u
                   FROM unnest(m.option_ids) u(u)
                  WHERE item_has_option_value(i.id, u.u)))) ORDER BY m.sort, m.created_at, m.id) AS jsonb_agg
           FROM item_media m
          WHERE m.item_id = i.id AND (m.kind = ANY (ARRAY['image'::text, 'video'::text]))), '[]'::jsonb) AS media,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', x.e ->> 'id'::text, 'label', x.e ->> 'label'::text, 'price', (x.e ->> 'price'::text)::numeric) ORDER BY x.n) AS jsonb_agg
           FROM jsonb_array_elements(
                CASE
                    WHEN jsonb_typeof(i.variants) = 'array'::text THEN i.variants
                    ELSE '[]'::jsonb
                END) WITH ORDINALITY x(e, n)
          WHERE COALESCE(x.e ->> 'stock'::text, ''::text) <> '0'::text), '[]'::jsonb) AS variants,
    i.price_min,
    i.price_high,
    i.has_options,
    i.department_id,
    i.product_type_id,
    i.has_3d,
        CASE
            WHEN (EXISTS ( SELECT 1
               FROM item_variants v
              WHERE v.item_id = i.id)) THEN (( SELECT count(*) AS count
               FROM item_variants v
              WHERE v.item_id = i.id AND v.status <> 'unavailable'::text))::integer
            WHEN jsonb_typeof(i.variants) = 'array'::text THEN jsonb_array_length(i.variants)
            ELSE 0
        END AS option_count,
    COALESCE(( SELECT jsonb_agg(
                CASE
                    WHEN jsonb_typeof(x.e) = 'string'::text THEN ( SELECT to_jsonb(m.path) AS to_jsonb
                       FROM item_media m
                      WHERE m.id::text = (x.e #>> '{}'::text[]) AND m.item_id = i.id)
                    ELSE 'null'::jsonb
                END ORDER BY x.n) AS jsonb_agg
           FROM jsonb_array_elements(i.include_media) WITH ORDINALITY x(e, n)), '[]'::jsonb) AS include_media,
        CASE
            WHEN (i.delivery ->> 'mode'::text) = 'custom'::text AND NOT plan_feature_on(i.business_id, 'delivery'::text) THEN NULL::jsonb
            ELSE i.delivery
        END AS delivery,
    i.notices,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'label', x.e ->> 'label'::text, 'caption', x.e ->> 'caption'::text) ORDER BY x.n) AS jsonb_agg
           FROM jsonb_array_elements(i.gallery) WITH ORDINALITY x(e, n)
             JOIN item_media m ON m.id::text = (x.e ->> 'id'::text) AND m.item_id = i.id AND m.kind = 'extra'::text), '[]'::jsonb) AS gallery,
        CASE
            WHEN i.brand_page IS NULL THEN NULL::jsonb
            ELSE jsonb_build_object('banner', ( SELECT jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height) AS jsonb_build_object
               FROM item_media m
              WHERE m.id::text = (i.brand_page ->> 'banner'::text) AND m.item_id = i.id AND m.kind = 'extra'::text), 'cards', COALESCE(( SELECT jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'caption', x.e ->> 'caption'::text) ORDER BY x.n) AS jsonb_agg
               FROM jsonb_array_elements(COALESCE(i.brand_page -> 'cards'::text, '[]'::jsonb)) WITH ORDINALITY x(e, n)
                 JOIN item_media m ON m.id::text = (x.e ->> 'id'::text) AND m.item_id = i.id AND m.kind = 'extra'::text), '[]'::jsonb))
        END AS brand_page,
    i.measure_min,
    i.measure_step,
    i.local_only,
    i.blocked_countries,
    i.works_with,
    b.currency AS currency,
    b.country AS country
   FROM items i
     JOIN businesses b ON b.id = i.business_id
  WHERE business_is_visible(b.*) AND i.visible AND NOT i.draft AND NOT i.hidden_by_admin AND NOT i.removed_by_admin AND item_is_listed(i.availability);

create or replace view public.public_flash_sales with (security_barrier=true) as
 SELECT s.id,
    s.business_id,
    s.item_id,
    s.headline,
    s.starts_at,
    s.ends_at,
    s.discount_type,
    s.discount_value,
    s.variant_overrides,
    s.quantity_note,
    i.name AS item_name,
    i.description AS item_description,
    i.section AS item_section,
    i.price_type AS item_price_type,
    i.unit AS item_unit,
    i.availability AS item_availability,
    ( SELECT m.path
           FROM item_media m
          WHERE m.item_id = i.id AND m.kind = 'image'::text
          ORDER BY m.sort, m.created_at
         LIMIT 1) AS item_image_path,
    i.price AS regular_price,
    d.p AS sale_price,
    i.price - d.p AS savings,
        CASE
            WHEN i.price > 0::numeric THEN round((i.price - d.p) / i.price * 100::numeric)
            ELSE 0::numeric
        END AS discount_percent,
    b.slug AS business_slug,
    b.name AS business_name,
    b.category_id AS business_category_id,
    b.town AS business_town,
    b.county AS business_county,
    b.lat AS business_lat,
    b.lng AS business_lng,
    b.phone AS business_phone,
    b.whatsapp AS business_whatsapp,
    b.logo_path AS business_logo_path,
    b.verification_level AS business_verification_level,
    b.hours AS business_hours,
    now() AS server_now,
    floor(EXTRACT(epoch FROM s.ends_at - now()) * 1000::numeric)::bigint AS remaining_ms,
    public_exceptions(b.exceptions) AS business_exceptions,
    b.timezone AS business_timezone,
    s.variant_target,
    ( SELECT jsonb_agg(jsonb_build_object('combo', v.combo_key, 'choice', v.choice, 'regularPrice', v.price, 'salePrice', fp.p) ORDER BY v.sort) AS jsonb_agg
           FROM item_variants v
             CROSS JOIN LATERAL ( SELECT flash_combo_price(s.*, v.combo_key, v.price) AS p) fp
          WHERE v.item_id = i.id AND v.status <> 'unavailable'::text AND v.price IS NOT NULL AND fp.p IS NOT NULL) AS variant_flash,
    b.currency AS currency,
    b.country AS country
   FROM flash_sales s
     JOIN items i ON i.id = s.item_id
     JOIN businesses b ON b.id = s.business_id
     CROSS JOIN LATERAL ( SELECT
                CASE
                    WHEN s.variant_target = 'all'::text AND jsonb_array_length(s.variant_overrides) = 0 THEN flash_discounted_price(s.discount_type, s.discount_value, i.price)
                    ELSE flash_headline_price(s.*, i.price)
                END AS p) d
  WHERE (s.status = ANY (ARRAY['scheduled'::text, 'live'::text])) AND now() >= s.starts_at AND now() < s.ends_at AND business_is_visible(b.*) AND i.visible AND NOT i.hidden_by_admin AND NOT i.removed_by_admin AND (i.availability <> ALL (ARRAY['out_of_stock'::text, 'unavailable'::text])) AND i.price IS NOT NULL AND (i.price_type = ANY (ARRAY['fixed'::text, 'from'::text])) AND d.p > 0::numeric AND (d.p < i.price OR s.variant_target = 'chosen'::text OR jsonb_array_length(s.variant_overrides) > 0);

create or replace view public.public_offers with (security_barrier=true) as
 SELECT o.id,
    o.business_id,
    o.title,
    o.description,
    o.starts_at,
    o.ends_at,
    o.created_at,
    o.kind,
    o.config,
    o.conditions,
    o.chip_text,
    o.code,
    o.terms,
    p.items,
    o.scope,
    b.currency AS currency,
    b.country AS country
   FROM offers o
     JOIN businesses b ON b.id = o.business_id
     CROSS JOIN LATERAL ( SELECT COALESCE(jsonb_agg(jsonb_build_object('item_id', oi.item_id, 'role', oi.role) ORDER BY oi.sort, oi.role, oi.item_id), '[]'::jsonb) AS items,
            count(*) FILTER (WHERE oi.role = 'main'::text) AS mains,
            count(*) FILTER (WHERE oi.role = 'with'::text) AS withs
           FROM offer_items oi
             JOIN items i ON i.id = oi.item_id
          WHERE oi.offer_id = o.id AND i.visible AND NOT i.draft AND NOT i.hidden_by_admin AND NOT i.removed_by_admin AND item_is_listed(i.availability)) p
  WHERE business_is_visible(b.*) AND o.kind IS NOT NULL AND o.active AND NOT o.hidden_by_admin AND NOT o.removed_by_admin AND (o.starts_at IS NULL OR o.starts_at <= now()) AND (o.ends_at IS NULL OR o.ends_at > now()) AND (o.scope = 'store'::text OR (p.mains + p.withs) > 0 AND (o.kind <> 'bundle'::text OR p.mains > 0 AND p.withs > 0));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Browse and search functions: carry `currency`, and compare prices in the visitor's currency
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.products_snapshot(p_limit integer DEFAULT 10000)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with capped as (
    select i.id, i.business_id, i.name, left(i.description, 160) as description, i.section, i.price, i.currency, i.price_type,
           i.unit, i.availability, i.stock_left, i.created_at, i.image_paths ->> 0 as image_path, i.brand, i.price_min, i.price_high, i.has_options, i.option_count, i.department_id, i.product_type_id, i.has_3d, nullif(i.video_paths, '[]'::jsonb) as video_paths
    from public.public_items i
    order by i.created_at desc, i.id
    limit least(greatest(coalesce(p_limit, 10000), 1), 50000) + 1
  ), kept as (
    select * from capped order by created_at desc, id limit least(greatest(coalesce(p_limit, 10000), 1), 50000)
  )
  select jsonb_build_object(
    'truncated', (select count(*) from capped) > least(greatest(coalesce(p_limit, 10000), 1), 50000),
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id)
      from (
        select k.id, k.business_id, k.name, k.description, k.section, k.price, k.currency, k.price_type, k.unit, k.availability, k.stock_left,
               k.created_at, k.image_path, k.brand, k.video_paths, public.item_size_values_public(k.id) as size_values, k.price_min, k.price_high as price_max, k.price_min < k.price_high as has_price_range, k.has_options, k.option_count, k.department_id, k.product_type_id, k.has_3d,
               f.id as sale_id, f.sale_price, f.starts_at as sale_starts_at, f.ends_at as sale_ends_at, f.headline as sale_headline
        from kept k
        left join lateral (
          select s.id, s.sale_price, s.starts_at, s.ends_at, s.headline
          from public.public_flash_sales s
          where s.item_id = k.id
          order by s.sale_price asc, s.id
          limit 1
        ) f on true
      ) x), '[]'::jsonb),
    'businesses', coalesce((
      select jsonb_agg(to_jsonb(b))
      from (
        select id, slug, name, plan_key, verification_level, category_id, town, county, hours, exceptions, timezone, currency, country
        from public.public_businesses
        where id in (select business_id from kept)
      ) b), '[]'::jsonb)
  );
$function$;

CREATE OR REPLACE FUNCTION public.products_by_ids(p_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '8s'
AS $function$
declare
  -- A plain variable, not an expression: only a bare value reaches through the security_barrier view to the index (an
  -- expression such as p_ids[1:3000] is evaluated after the view, row by row, over every public item).
  v_ids uuid[] := coalesce(p_ids[1:3000], '{}'::uuid[]);
  v_shops uuid[];
  v_out jsonb;
begin
  -- The stores, as a plain list for the same reason (a join to the list of items would be checked against every store).
  select coalesce(array_agg(distinct i.business_id), '{}') into v_shops from public.items i where i.id = any(v_ids);

  with wanted as (
    select u.id, min(u.n) as n
    from unnest(v_ids) with ordinality as u(id, n)
    group by u.id
  ), kept as (
    select w.n, i.*
    from (
      select i.id, i.business_id, i.name, left(i.description, 160) as description, i.section, i.price, i.currency, i.price_type,
             i.unit, i.availability, i.stock_left, i.created_at, i.image_paths ->> 0 as image_path, i.brand, i.price_min, i.price_high,
             i.has_options, i.option_count, i.department_id, i.product_type_id, i.has_3d, nullif(i.video_paths, '[]'::jsonb) as video_paths
      from public.public_items i
      where i.id = any(v_ids)
    ) i
    join wanted w on w.id = i.id
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) - 'n' order by x.n)
      from (
        select k.n, k.id, k.business_id, k.name, k.description, k.section, k.price, k.currency, k.price_type, k.unit, k.availability, k.stock_left,
               k.created_at, k.image_path, k.brand, k.video_paths, public.item_size_values_public(k.id) as size_values, k.price_min,
               k.price_high as price_max, k.price_min < k.price_high as has_price_range, k.has_options, k.option_count, k.department_id,
               k.product_type_id, k.has_3d,
               f.id as sale_id, f.sale_price, f.starts_at as sale_starts_at, f.ends_at as sale_ends_at, f.headline as sale_headline
        from kept k
        left join lateral (
          select s.id, s.sale_price, s.starts_at, s.ends_at, s.headline
          from public.public_flash_sales s
          where s.item_id = k.id
          order by s.sale_price asc, s.id
          limit 1
        ) f on true
      ) x), '[]'::jsonb),
    'businesses', coalesce((
      select jsonb_agg(to_jsonb(b))
      from (
        select id, slug, name, plan_key, verification_level, category_id, town, county, hours, exceptions, timezone, currency, country
        from public.public_businesses
        where id = any(v_shops)
      ) b), '[]'::jsonb),
    'facts', coalesce((
      select jsonb_object_agg(it.id, f.facts)
      from public.items it
      cross join lateral (
        select public.item_search_facts(it.specs, it.highlights, it.short_description, it.option_axes)
               || jsonb_strip_nulls(jsonb_build_object('productTypeId', it.product_type_id, 'departmentId', it.department_id)) as facts
      ) f
      where it.id in (select id from kept) and f.facts <> '{}'::jsonb
    ), '{}'::jsonb)
  ) into v_out;
  return v_out;
end $function$;

CREATE OR REPLACE FUNCTION public.browse_snapshot()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'businesses', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.id)
      from (
        select id, slug, name, category_id, plan_key, verification_level, tagline, description,
               phone, whatsapp, county, town, lat, lng, logo_path, cover_path, tags, hours, created_at, exceptions, timezone, currency, country
        from public.public_businesses
      ) x), '[]'::jsonb),
    'prices', coalesce((
      select jsonb_object_agg(q.business_id, q.lowest)
      from (
        select business_id, min(price) as lowest
        from public.public_items
        where price is not null and price_type in ('fixed', 'from', 'range')
        group by business_id
      ) q), '{}'::jsonb),
    'flash', coalesce((
      select jsonb_object_agg(q.business_id, q.ends)
      from (select business_id, jsonb_agg(ends_at) as ends from public.public_flash_sales group by business_id) q), '{}'::jsonb),
    -- An offer with no end date runs until the seller turns it off: its end is null here.
    'offers', coalesce((
      select jsonb_object_agg(q.business_id, q.ends)
      from (select business_id, jsonb_agg(ends_at) as ends from public.public_offers group by business_id) q), '{}'::jsonb),
    'categories', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.sort)
      from (select id, name, icon, sort, active from public.categories where active) c), '[]'::jsonb)
  );
$function$;

CREATE OR REPLACE FUNCTION public.public_department_browse(p_department text, p_type text DEFAULT NULL::text, p_limit integer DEFAULT 24, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dept public.departments;
  v_type public.product_types;
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
begin
  select * into v_dept from public.departments where id = p_department and active;
  if not found then return jsonb_build_object('department', null, 'type', null, 'total', 0, 'items', '[]'::jsonb); end if;
  if p_type is not null then
    select * into v_type from public.product_types where id = p_type and department_id = v_dept.id and active;
    if not found then return jsonb_build_object('department', jsonb_build_object('id', v_dept.id, 'name', v_dept.name), 'type', null, 'total', 0, 'items', '[]'::jsonb); end if;
  end if;
  select count(*)::int into v_total from public.public_items i where i.department_id = v_dept.id and (p_type is null or i.product_type_id = p_type);
  return jsonb_build_object(
    'department', jsonb_build_object('id', v_dept.id, 'name', v_dept.name),
    'type', case when p_type is null then null else jsonb_build_object('id', v_type.id, 'name', v_type.name) end,
    'total', v_total,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'name', x.name, 'price', x.price, 'currency', x.currency, 'priceMax', x.price_max, 'priceType', x.price_type, 'unit', x.unit, 'availability', x.availability,
               'priceMin', x.price_min, 'priceHigh', x.price_high, 'hasOptions', x.has_options, 'brand', x.brand, 'productTypeId', x.product_type_id,
               'imagePaths', x.image_paths, 'createdAt', x.created_at,
               'business', jsonb_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'town', b.town, 'categoryId', b.category_id, 'currency', b.currency)) order by x.created_at desc, x.id)
        from (select i.* from public.public_items i
               where i.department_id = v_dept.id and (p_type is null or i.product_type_id = p_type)
               order by i.created_at desc, i.id limit v_limit offset v_offset) x
        join public.public_businesses b on b.id = x.business_id), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.similar_item_candidates(p_item_id uuid, p_terms text[] DEFAULT '{}'::text[], p_limit integer DEFAULT 120)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET statement_timeout TO '3s'
AS $function$
declare
  v_business uuid;
  v_section text;
  v_type text;
  v_query tsquery;
  v_limit integer := least(300, greatest(1, coalesce(p_limit, 120)));
  -- About sqrt(600 x rows): the size at which "read every match" and "walk newest-first until 600 are found" cost the same.
  v_probe integer := least(60000, greatest(2000, floor(sqrt(600.0 * greatest(1000, (select c.reltuples from pg_class c where c.oid = 'public.items'::regclass))))::integer));
  v_rare boolean := false;
  v_ids uuid[];
  v_out jsonb;
begin
  select pi.business_id, nullif(lower(btrim(pi.section)), ''), nullif(btrim(pi.product_type_id), '')
    into v_business, v_section, v_type
    from public.public_items pi
   where pi.id = p_item_id;
  if v_business is null then return '[]'::jsonb; end if;
  -- "other" and no type are no evidence of what the item is: no typed pool.
  if v_type = 'other' then v_type := null; end if;

  -- Letters and digits only, so the words can never alter the query; at most 24 of them.
  select to_tsquery('simple', string_agg(quote_literal(t.term), ' | '))
    into v_query
    from (
      select distinct left(regexp_replace(lower(x), '[^a-z0-9]', '', 'g'), 30) as term
        from unnest(coalesce(p_terms, '{}'::text[])) as x
       limit 24
    ) t
   where t.term <> '';

  if v_query is null and v_section is null and v_type is null then return '[]'::jsonb; end if;

  -- How common is this word? Reading at most v_probe matches is cheap whatever the table size.
  if v_query is not null then
    select count(*) < v_probe into v_rare
      from (select 1 from public.items i where to_tsvector('simple', coalesce(i.name, '')) @@ v_query limit v_probe) p;
  end if;

  -- Stage 1: a bounded pool, newest first. Never the whole set of matches, and never the view, which is costly per row.
  --   rare word:   read all of its matches through the word index (at most v_probe), keep the newest 600
  --   common word: walk the newest-first index and stop at 600
  with named_rare as materialized (
    select i.id, i.business_id, i.created_at
      from public.items i
     where v_rare and v_query is not null and to_tsvector('simple', coalesce(i.name, '')) @@ v_query
       and i.business_id <> v_business and i.visible and not i.draft and not i.hidden_by_admin and not i.removed_by_admin
       and public.item_is_listed(i.availability)
     limit v_probe
  ), named_common as (
    select i.id, i.business_id, i.created_at
      from public.items i
     where not v_rare and v_query is not null and to_tsvector('simple', coalesce(i.name, '')) @@ v_query
       and i.business_id <> v_business and i.visible and not i.draft and not i.hidden_by_admin and not i.removed_by_admin
       and public.item_is_listed(i.availability)
     order by i.created_at desc, i.id limit 600
  ), named as (
    select id, business_id, created_at from (select * from named_rare order by created_at desc, id limit 600) r
    union all
    select id, business_id, created_at from named_common
  ), sectioned as (
    select i.id, i.business_id, i.created_at
      from public.items i
     where v_section is not null and lower(btrim(i.section)) = v_section
       and i.business_id <> v_business and i.visible and not i.draft and not i.hidden_by_admin and not i.removed_by_admin
       and public.item_is_listed(i.availability)
     order by i.created_at desc, i.id limit 300
  ), typed as (
    select i.id, i.business_id, i.created_at
      from public.items i
     where v_type is not null and i.product_type_id = v_type and i.product_type_id <> 'other'
       and i.business_id <> v_business and i.visible and not i.draft and not i.hidden_by_admin and not i.removed_by_admin
       and public.item_is_listed(i.availability)
     order by i.created_at desc, i.id limit 300
  ), pool as (
    select u.id, u.business_id, u.created_at, bool_or(u.by_name) as by_name, bool_or(u.by_section) as by_section, bool_or(u.by_type) as by_type
      from (select n.id, n.business_id, n.created_at, true as by_name, false as by_section, false as by_type from named n
            union all
            select s.id, s.business_id, s.created_at, false, true, false from sectioned s
            union all
            select t.id, t.business_id, t.created_at, false, false, true from typed t) u
     group by u.id, u.business_id, u.created_at
  ), ranked as (
    select p.*, row_number() over (partition by p.business_id order by p.by_type desc, p.by_name desc, p.by_section desc, p.created_at desc, p.id) as rn
      from pool p
  )
  -- Stage 2: at most three per store, each store's best first, a little more than will be returned (some may drop out below).
  select array_agg(r.id order by r.rn, r.by_type desc, r.by_name desc, r.by_section desc, r.created_at desc, r.id)
    into v_ids
    from (select * from ranked where rn <= 3 order by rn, by_type desc, by_name desc, by_section desc, created_at desc, id limit v_limit * 2) r;
  if v_ids is null then return '[]'::jsonb; end if;

  -- Stage 3: the exact visibility rules, by asking public_items about only these few ids. The rules stay defined in that one view.
  select coalesce(jsonb_agg(f.j order by f.pos), '[]'::jsonb)
    into v_out
    from (
      select g.j, g.pos, row_number() over (order by g.pos) as place
        from (
          select array_position(v_ids, card.id) as pos,
                 jsonb_build_object(
                   'id', card.id, 'business_id', card.business_id, 'name', card.name, 'description', card.description,
                   'price', card.price, 'currency', card.currency, 'price_type', card.price_type, 'unit', card.unit, 'section', card.section,
                   'availability', card.availability, 'stock_left', card.stock_left, 'image_paths', card.image_paths,
                   'video_paths', card.video_paths, 'media', card.media, 'sort', card.sort, 'created_at', card.created_at,
                   'brand', card.brand, 'product_type_id', card.product_type_id
                 ) as j
            from public.public_items card
           where card.id = any(v_ids)
        ) g
    ) f
   where f.place <= v_limit;

  return v_out;
end $function$;

drop function if exists public.search_trending_resolve(p_label text);
drop function if exists public.search_example_item(p_term text);

CREATE OR REPLACE FUNCTION public.search_example_item(p_term text)
 RETURNS TABLE(item_id uuid, label text, slug text, image text, price numeric, currency text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET statement_timeout TO '2s'
AS $function$
  with m as materialized (
    select i.id, i.name, i.business_id, b.slug, coalesce(i.price_min, i.price) as price, b.currency, i.created_at
    from public.items i
    join public.businesses b on b.id = i.business_id and public.business_is_visible(b)
    where public.item_search_doc(i.name, i.brand, i.section) @@ public.search_tsquery(public.search_query_tokens(p_term))
      and public.item_is_public(i.visible, i.draft, i.hidden_by_admin, i.removed_by_admin, i.availability)
    limit 2000
  )
  select m.id, m.name, m.slug,
         (select x.path from public.item_media x where x.item_id = m.id and x.kind = 'image' order by x.sort, x.created_at, x.id limit 1),
         m.price, m.currency
  from m
  order by exists (select 1 from public.item_media x where x.item_id = m.id and x.kind = 'image') desc, m.created_at desc, m.id
  limit 1
$function$;

revoke all on function public.search_example_item(p_term text) from public;
grant execute on function public.search_example_item(p_term text) to service_role;

CREATE OR REPLACE FUNCTION public.search_trending_resolve(p_label text)
 RETURNS TABLE(kind text, item_id uuid, name text, slug text, image text, price numeric, currency text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET statement_timeout TO '5s'
AS $function$
declare
  v_key text := public.search_key(p_label);
  r record;
begin
  if v_key = '' then return; end if;

  select st.label, st.ref as slug, b.logo_path as image into r
  from public.search_terms st
  join public.businesses b on b.slug = st.ref and public.business_is_visible(b)
  where st.kind = 'store' and st.key = v_key limit 1;
  if found then
    return query select 'store'::text, null::uuid, r.label, r.slug, r.image, null::numeric, null::text;
    return;
  end if;

  select st.label, st.ref as slug into r from public.search_terms st where st.kind = 'category' and st.key = v_key limit 1;
  if found then
    return query select 'category'::text, null::uuid, r.label, r.slug, null::text, null::numeric, null::text;
    return;
  end if;

  select i.id as item_id, i.name, b.slug,
         (select x.path from public.item_media x where x.item_id = i.id and x.kind = 'image' order by x.sort, x.created_at, x.id limit 1) as image,
         coalesce(i.price_min, i.price) as price, b.currency into r
  from public.flash_sales fs
  join public.items i on i.id = fs.item_id
  join public.businesses b on b.id = fs.business_id
  where fs.status = 'live' and fs.starts_at <= now() and fs.ends_at > now()
    and public.item_is_public(i.visible, i.draft, i.hidden_by_admin, i.removed_by_admin, i.availability)
    and public.business_is_visible(b)
    and public.item_search_doc(i.name, i.brand, i.section) @@ public.search_tsquery(public.search_query_tokens(p_label))
  order by fs.ends_at limit 1;
  if found then
    return query select 'flash'::text, r.item_id, r.name, r.slug, r.image, r.price, r.currency;
    return;
  end if;

  return query select 'product'::text, e.item_id, e.label, e.slug, e.image, e.price, e.currency from public.search_example_item(p_label) e;
end $function$;

revoke all on function public.search_trending_resolve(p_label text) from public;
grant execute on function public.search_trending_resolve(p_label text) to anon, authenticated, service_role;

drop function if exists public.search_businesses(p_query text, p_category text, p_county text, p_town text, p_open_now boolean, p_verified boolean, p_featured boolean, p_lat double precision, p_lng double precision, p_radius_km double precision, p_min_price numeric, p_max_price numeric, p_sort text, p_seed text, p_page integer, p_page_size integer);

CREATE OR REPLACE FUNCTION public.search_businesses(p_query text DEFAULT ''::text, p_category text DEFAULT NULL::text, p_county text DEFAULT NULL::text, p_town text DEFAULT NULL::text, p_open_now boolean DEFAULT false, p_verified boolean DEFAULT false, p_featured boolean DEFAULT false, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_radius_km double precision DEFAULT NULL::double precision, p_min_price numeric DEFAULT NULL::numeric, p_max_price numeric DEFAULT NULL::numeric, p_sort text DEFAULT 'relevance'::text, p_seed text DEFAULT ''::text, p_page integer DEFAULT 1, p_page_size integer DEFAULT 12, p_price_currency text DEFAULT 'KES'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET statement_timeout TO '3s'
AS $function$
declare
  v_tokens text[] := public.search_tokens(p_query);
  v_size integer := least(100, greatest(1, coalesce(p_page_size, 12)));
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_sort text := case when p_sort in ('relevance', 'distance', 'newest', 'price_asc', 'price_desc') then p_sort when p_sort = 'rating' then 'newest' else 'relevance' end;
  v_origin extensions.geography := case when p_lat between -90 and 90 and p_lng between -180 and 180
    then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography end;
  v_now timestamptz := now();
  v_seed text := left(coalesce(p_seed, ''), 40);
  v_out jsonb;
begin
  with base as (
    select
      to_jsonb(pb) as doc,
      pb.id,
      pb.created_at,
      (pb.plan_key = 'premium') as premium,
      case when v_origin is not null and b.geo is not null then extensions.st_distance(b.geo, v_origin) / 1000.0 end as dist,
      pr.from_price,
      -- the price in the visitor's currency, in major units (an estimate when the shop prices in another currency): what the Min and Max
      -- boxes and the price sort compare. null when there is no usable rate, so such a shop is left out of a price filter, never mis-compared.
      public.fx_estimate_major(pr.from_price, pb.currency, upper(coalesce(p_price_currency, 'KES'))) as from_cmp,
      pb.hours,
      pb.exceptions,
      n.name_text, n.tag_text, n.cat_text, n.area_text, n.body_text
    from public.public_businesses pb
    join public.businesses b on b.id = pb.id
    left join public.categories c on c.id = pb.category_id
    cross join lateral (
      select
        public.search_norm(pb.name) as name_text,
        public.search_norm(array_to_string(pb.tags, ' ')) as tag_text,
        public.search_norm(c.name) as cat_text,
        public.search_norm(coalesce(pb.town, '') || ' ' || coalesce(pb.county, '')) as area_text,
        public.search_norm(coalesce(pb.tagline, '') || ' ' || coalesce(pb.description, '')) as body_text
    ) n
    left join lateral (
      select min(coalesce(i.price_min, i.price)) as from_price
      from public.public_items i
      where i.business_id = pb.id and i.price_type in ('fixed', 'from', 'range') and i.price is not null
    ) pr on true
    where (p_category is null or pb.category_id = p_category)
      and (p_county is null or pb.county = p_county)
      and (p_town is null or replace(public.search_norm(pb.town), ' ', '-') = p_town)
      and (not coalesce(p_verified, false) or pb.verification_level = 'verified')
      and (not coalesce(p_featured, false) or pb.plan_key = 'premium')
      and (v_origin is null or p_radius_km is null or p_radius_km <= 0
           or (b.geo is not null and extensions.st_dwithin(b.geo, v_origin, p_radius_km * 1000.0)))
      and (not coalesce(p_open_now, false) or public.hours_open_in(pb.hours, pb.exceptions, v_now, b.timezone))
  ),
  scored as (
    select base.*,
      coalesce((
        select case when bool_or(w is null) then -1 else sum(w) end
        from (
          select greatest(
            case when strpos(base.name_text, t) > 0 then 5 end,
            case when strpos(base.tag_text, t) > 0 then 4 end,
            case when strpos(base.cat_text, t) > 0 then 3 end,
            case when strpos(base.area_text, t) > 0 then 2 end,
            case when strpos(base.body_text, t) > 0 then 1 end
          ) as w
          from unnest(v_tokens) t
        ) x
      ), 0) as score
    from base
  ),
  matched as (
    select * from scored
    where score >= 0
      and (p_min_price is null or (from_cmp is not null and from_cmp >= p_min_price))
      and (p_max_price is null or (from_cmp is not null and from_cmp <= p_max_price))
  ),
  ranked as (
    select m.*,
      count(*) over () as total,
      row_number() over (
        order by
          (v_sort = 'relevance' and not premium)::int,
          case when v_sort = 'relevance' then score end desc,
          case when v_sort = 'relevance' and premium then md5(v_seed || ':' || id::text) end,
          case when v_sort = 'distance' or (v_sort = 'relevance' and not premium) then dist end nulls last,
          case when v_sort = 'price_asc' then from_cmp end nulls last,
          case when v_sort = 'price_desc' then from_cmp end desc nulls last,
          created_at desc,
          id
      ) as rn
    from matched m
  )
  select jsonb_build_object(
    'total', coalesce((select max(total) from ranked), 0),
    'items', coalesce((
      select jsonb_agg(
        doc || jsonb_build_object('distance_km', dist, 'is_open', public.hours_open_in(hours, exceptions, v_now, (select bb.timezone from public.businesses bb where bb.id = ranked.id)), 'from_price', from_price)
        order by rn
      )
      from ranked
      where rn > (v_page - 1) * v_size and rn <= v_page * v_size
    ), '[]'::jsonb)
  )
  into v_out;

  return v_out || jsonb_build_object('page', v_page, 'page_size', v_size);
end $function$;

revoke all on function public.search_businesses(p_query text, p_category text, p_county text, p_town text, p_open_now boolean, p_verified boolean, p_featured boolean, p_lat double precision, p_lng double precision, p_radius_km double precision, p_min_price numeric, p_max_price numeric, p_sort text, p_seed text, p_page integer, p_page_size integer, p_price_currency text) from public;
grant execute on function public.search_businesses(p_query text, p_category text, p_county text, p_town text, p_open_now boolean, p_verified boolean, p_featured boolean, p_lat double precision, p_lng double precision, p_radius_km double precision, p_min_price numeric, p_max_price numeric, p_sort text, p_seed text, p_page integer, p_page_size integer, p_price_currency text) to anon, authenticated, service_role;

drop function if exists public.search_facets(p_query text, p_category text);

CREATE OR REPLACE FUNCTION public.search_facets(p_query text DEFAULT ''::text, p_category text DEFAULT NULL::text, p_price_currency text DEFAULT 'KES'::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET statement_timeout TO '3s'
AS $function$
  with tokens as (select public.search_tokens(p_query) as t),
  scored as (
    select pb.id, pb.category_id, pb.town, pb.county, pr.from_price,
      public.fx_estimate_major(pr.from_price, pb.currency, upper(coalesce(p_price_currency, 'KES'))) as from_cmp,
      coalesce((
        select case when bool_or(w is null) then -1 else sum(w) end
        from (
          select greatest(
            case when strpos(public.search_norm(pb.name), t) > 0 then 5 end,
            case when strpos(public.search_norm(array_to_string(pb.tags, ' ')), t) > 0 then 4 end,
            case when strpos(public.search_norm(c.name), t) > 0 then 3 end,
            case when strpos(public.search_norm(coalesce(pb.town, '') || ' ' || coalesce(pb.county, '')), t) > 0 then 2 end,
            case when strpos(public.search_norm(coalesce(pb.tagline, '') || ' ' || coalesce(pb.description, '')), t) > 0 then 1 end
          ) as w
          from unnest((select tokens.t from tokens)) t
        ) x
      ), 0) as score
    from public.public_businesses pb
    left join public.categories c on c.id = pb.category_id
    left join lateral (
      select min(coalesce(i.price_min, i.price)) as from_price from public.public_items i
      where i.business_id = pb.id and i.price_type in ('fixed', 'from', 'range') and i.price is not null
    ) pr on true
    where p_category is null or pb.category_id = p_category
  ),
  matched as (select * from scored where score >= 0)
  select jsonb_build_object(
    'towns', coalesce((
      select jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'county', county, 'count', n) order by lower(name), slug)
      from (
        select replace(public.search_norm(town), ' ', '-') as slug, min(town) as name, min(county) as county, count(*) as n
        from matched where public.search_norm(town) <> '' group by 1
      ) tw
    ), '[]'::jsonb),
    'price', (select case when count(from_cmp) > 0 then jsonb_build_object('min', min(from_cmp), 'max', max(from_cmp)) end from matched),
    'category_ids', coalesce((select jsonb_agg(distinct category_id) from matched), '[]'::jsonb)
  )
$function$;

revoke all on function public.search_facets(p_query text, p_category text, p_price_currency text) from public;
grant execute on function public.search_facets(p_query text, p_category text, p_price_currency text) to anon, authenticated, service_role;


-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Admin > Automation shows, pauses and runs the fx-rates job like the others (scripts/cron-schedule.test.mjs requires every scheduled job to
--    be in this list). It is an HTTP job, so "Run now" needs nothing special.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_job_names() returns text[]
language sql immutable as $$ select array['dispatch-messages', 'daily-lifecycle', 'proofs-purge', 'media-gc', 'search-rollups', 'pay-reconcile', 'trending', 'deletion-expiry', 'fx-rates'] $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. A shop outside Kenya can place its pin: the Kenya box applies to Kenyan shops only
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seller_set_location(p_lat double precision, p_lng double precision, p_address text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_biz uuid := public.my_business_id();
  v_row public.businesses;
  v_country text;
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  -- A position on Earth (and not 0, 0, which is what "not set" looks like). A Kenyan shop must also sit inside Kenya's box, exactly as before; a shop
  -- in another country has no outline to check against, so any real position is accepted (shared/src/places.js says the same).
  select b.country into v_country from public.businesses b where b.id = v_biz;
  if p_lat is null or p_lng is null
     or p_lat <> p_lat or p_lng <> p_lng
     or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or (p_lat = 0 and p_lng = 0)
     or (v_country = 'KE' and (p_lat not between -5 and 5.5 or p_lng not between 33.5 and 42)) then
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
end $function$;
