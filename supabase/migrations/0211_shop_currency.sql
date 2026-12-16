-- 0211: a shop prices in KES or in USD, and its prices are stored in that currency.
-- businesses.currency is 'KES' (default, so every existing shop is unchanged) or 'USD'. Item, option, quantity, sale and offer
-- amounts are stored exactly as the seller typed them, in the shop's currency. The public site converts them for display.
-- The currency is locked once the shop has an item with a price, so existing amounts are never reinterpreted.
-- Plan fees (plans.price_kes) are always KES and are not affected.
-- Safe to run more than once.

alter table public.businesses add column if not exists currency text not null default 'KES';
alter table public.businesses drop constraint if exists businesses_currency_check;
alter table public.businesses add constraint businesses_currency_check check (currency in ('KES', 'USD'));

-- 1. The public view carries each shop's currency.
do $$
declare
  v_def text;
  v_at integer;
begin
  select pg_get_viewdef('public.public_businesses'::regclass) into strict v_def;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'public_businesses' and column_name = 'currency') then
    v_def := rtrim(btrim(v_def), ';');
    v_at := length(v_def) - position(reverse(' FROM businesses b') in reverse(v_def)) - length(' FROM businesses b') + 2;
    if v_at < 1 or substr(v_def, v_at, length(' FROM businesses b')) <> ' FROM businesses b' then raise exception 'public_businesses: outer FROM not found'; end if;
    v_def := substr(v_def, 1, v_at - 1) || ', b.currency' || substr(v_def, v_at);
    execute 'create or replace view public.public_businesses with (security_barrier = true) as ' || v_def;
  end if;
end $$;
revoke all on public.public_businesses from public;
grant select on public.public_businesses to anon, authenticated, service_role;

-- 2. The two snapshot functions list the business columns they return (see 0206): add currency after country.
do $$
declare
  v_def text;
  v_new text;
begin
  select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'browse_snapshot';
  if position('country, currency' in v_def) = 0 then
    v_new := replace(v_def, 'timezone, country', 'timezone, country, currency');
    if v_new = v_def then raise exception 'browse_snapshot: business column list not found'; end if;
    execute v_new;
  end if;
  select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'products_snapshot';
  if position('country, currency' in v_def) = 0 then
    v_new := replace(v_def, 'timezone, country', 'timezone, country, currency');
    if v_new = v_def then raise exception 'products_snapshot: business column list not found'; end if;
    execute v_new;
  end if;
end $$;

-- 3. The seller reads and sets the shop currency.
create or replace function public.seller_currency() returns text
language sql stable security definer set search_path = public as $$
  select b.currency from public.businesses b where b.id = public.my_business_id()
$$;
revoke all on function public.seller_currency() from public, anon;
grant execute on function public.seller_currency() to authenticated, service_role;

create or replace function public.seller_set_currency(p_currency text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id();
  v_now text;
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_currency is null or p_currency not in ('KES', 'USD') then raise exception 'invalid_currency' using errcode = 'P0001'; end if;
  perform 1 from public.businesses b where b.id = v_biz for update;
  select b.currency into v_now from public.businesses b where b.id = v_biz;
  if v_now = p_currency then return v_now; end if;
  if exists (select 1 from public.items i where i.business_id = v_biz and i.price is not null)
     or exists (select 1 from public.item_variants v join public.items i on i.id = v.item_id where i.business_id = v_biz and v.price is not null) then
    raise exception 'currency_locked' using errcode = 'P0001';
  end if;
  update public.businesses b set currency = p_currency where b.id = v_biz;
  perform public.write_audit(v_biz, 'currency_updated', 'business', v_biz::text, jsonb_build_object('currency', p_currency));
  return p_currency;
end $$;
revoke all on function public.seller_set_currency(text) from public, anon;
grant execute on function public.seller_set_currency(text) to authenticated, service_role;
