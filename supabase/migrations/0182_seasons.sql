-- 0182_seasons.sql
-- Seasons (Christmas, Black Friday, Easter, Ramadhan), additive. The admin switches a season on for a date range; while it runs, shops can tie
-- items to it and attach a free gift, and the buyer site shows the season layer. When the end date passes (or the admin switches it off) the
-- layer disappears and the ties are swept, so every shop and every item is back to normal. Nothing existing is changed.
-- The shop may also set its own start and end day for an item inside the season (both empty means the whole season). Seasons and ties start and
-- end by themselves on their dates; several seasons can be scheduled ahead as long as they do not overlap.
-- Rollback: drop the functions below, then drop table public.season_items, public.seasons.

-- Safe to run more than once. An older four-argument version of this function, if one was ever installed, is replaced.
drop function if exists public.seller_set_item_season(uuid, boolean, text, text);

create table if not exists public.seasons (
  id text primary key check (id ~ '^[a-z0-9-]{2,30}$'),
  name text not null check (char_length(name) between 2 and 60),
  theme text not null check (theme in ('christmas', 'blackfriday', 'easter', 'ramadhan')),
  headline text not null default '' check (char_length(headline) <= 80),
  subline text not null default '' check (char_length(subline) <= 200),
  starts_on date not null,
  ends_on date not null,
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint seasons_dates check (ends_on >= starts_on)
);
alter table public.seasons enable row level security;
revoke all on public.seasons from public, anon, authenticated;

create table if not exists public.season_items (
  season_id text not null references public.seasons (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  gift_title text check (gift_title is null or char_length(gift_title) between 2 and 60),
  gift_note text check (gift_note is null or char_length(gift_note) <= 160),
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now(),
  primary key (season_id, item_id),
  constraint season_items_window check ((starts_on is null and ends_on is null) or (starts_on is not null and ends_on is not null and ends_on >= starts_on))
);
alter table public.season_items enable row level security;
revoke all on public.season_items from public, anon, authenticated;

insert into public.seasons (id, name, theme, headline, subline, starts_on, ends_on) values
  ('christmas', 'Christmas & New Year', 'christmas', 'Make this Christmas count', 'Gifts, food and party picks from shops near you.', make_date(extract(year from now())::int, 12, 1), make_date(extract(year from now())::int + 1, 1, 5)),
  ('blackfriday', 'Black Friday', 'blackfriday', 'Black Friday. Biggest prices of the year', 'One weekend of real discounts from verified shops.', make_date(extract(year from now())::int, 11, 27), make_date(extract(year from now())::int, 11, 30)),
  ('easter', 'Easter', 'easter', 'A happy Easter, shop by shop', 'Family meals, outfits and gifts for the long weekend.', make_date(extract(year from now())::int, 4, 3), make_date(extract(year from now())::int, 4, 6)),
  ('ramadhan', 'Ramadhan & Eid', 'ramadhan', 'Ramadhan Kareem', 'Iftar and suhoor essentials, dates, modest wear and Eid gifts.', make_date(extract(year from now())::int, 2, 18), make_date(extract(year from now())::int, 3, 20))
on conflict (id) do nothing;

create or replace function public.season_today() returns date language sql stable as $$ select (now() at time zone 'Africa/Nairobi')::date $$;

-- The one season that is switched on and inside its dates, or null. Ties of seasons that are over are swept here, so a shop's ticks drop on their own.
create or replace function public.season_live() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  delete from public.season_items si using public.seasons s
    where s.id = si.season_id and (s.ends_on < public.season_today() or not s.enabled or si.ends_on < public.season_today());
  select jsonb_build_object('id', s.id, 'name', s.name, 'theme', s.theme, 'headline', s.headline, 'subline', s.subline,
           'startsOn', s.starts_on, 'endsOn', s.ends_on)
    into v from public.seasons s
    where s.enabled and public.season_today() between s.starts_on and s.ends_on
    order by s.starts_on desc limit 1;
  return v;
end $$;

-- The season a shop can tie items to: the live one, or else the soonest one that is switched on and still to come.
create or replace function public.season_open() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb := public.season_live();
begin
  if v is not null then return v; end if;
  select jsonb_build_object('id', s.id, 'name', s.name, 'theme', s.theme, 'headline', s.headline, 'subline', s.subline,
           'startsOn', s.starts_on, 'endsOn', s.ends_on, 'upcoming', true)
    into v from public.seasons s where s.enabled and s.starts_on > public.season_today() order by s.starts_on limit 1;
  return v;
end $$;

create or replace function public.season_picks() returns table (item_id uuid, gift_title text, gift_note text)
language sql stable security definer set search_path = public as $$
  select si.item_id, si.gift_title, si.gift_note
    from public.season_items si join public.seasons s on s.id = si.season_id
    join public.public_items pi on pi.id = si.item_id
   where s.enabled and public.season_today() between s.starts_on and s.ends_on and (si.starts_on is null or si.starts_on <= public.season_today()) and (si.ends_on is null or si.ends_on >= public.season_today())
   order by si.created_at desc limit 24
$$;

create or replace function public.season_item(p_item uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('season', s.id, 'name', s.name, 'theme', s.theme, 'endsOn', s.ends_on, 'giftTitle', si.gift_title, 'giftNote', si.gift_note)
    from public.season_items si join public.seasons s on s.id = si.season_id
   where si.item_id = p_item and s.enabled and public.season_today() between s.starts_on and s.ends_on and (si.starts_on is null or si.starts_on <= public.season_today()) and (si.ends_on is null or si.ends_on >= public.season_today()) limit 1
$$;

create or replace function public.season_tied_shop(p_business uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.season_items si join public.seasons s on s.id = si.season_id join public.items i on i.id = si.item_id
    where i.business_id = p_business and s.enabled and public.season_today() between s.starts_on and s.ends_on and (si.starts_on is null or si.starts_on <= public.season_today()) and (si.ends_on is null or si.ends_on >= public.season_today()))
$$;

-- Seller: read and set the tie for one of their own items against the live season
create or replace function public.seller_item_season(p_item uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_biz uuid := public.my_business_id(); v_season jsonb := public.season_open(); r record;
begin
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if not exists (select 1 from public.items where id = p_item and business_id = v_biz) then raise exception 'item_not_found' using errcode = 'P0001'; end if;
  if v_season is null then return jsonb_build_object('season', null, 'tagged', false); end if;
  select gift_title, gift_note, starts_on, ends_on into r from public.season_items where season_id = v_season ->> 'id' and item_id = p_item;
  return jsonb_build_object('season', v_season, 'tagged', found, 'giftTitle', r.gift_title, 'giftNote', r.gift_note, 'from', r.starts_on, 'until', r.ends_on);
end $$;

create or replace function public.seller_set_item_season(p_item uuid, p_tagged boolean, p_gift_title text, p_gift_note text, p_from date default null, p_until date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_biz uuid := public.my_business_id(); v_season jsonb := public.season_open();
  v_title text := nullif(btrim(coalesce(p_gift_title, '')), ''); v_note text := nullif(btrim(coalesce(p_gift_note, '')), '');
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if v_season is null then raise exception 'no_live_season' using errcode = 'P0001'; end if;
  if p_tagged is null then raise exception 'invalid_tagged' using errcode = 'P0001'; end if;
  if (p_from is null) <> (p_until is null) or p_until < p_from
     or p_from < (v_season ->> 'startsOn')::date or p_until > (v_season ->> 'endsOn')::date or p_until < public.season_today() then
    raise exception 'invalid_item_window' using errcode = 'P0001';
  end if;
  if v_title is not null and char_length(v_title) not between 2 and 60 then raise exception 'invalid_gift_title' using errcode = 'P0001'; end if;
  if v_note is not null and char_length(v_note) > 160 then raise exception 'invalid_gift_note' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.items where id = p_item and business_id = v_biz) then raise exception 'item_not_found' using errcode = 'P0001'; end if;
  if p_tagged then
    insert into public.season_items (season_id, item_id, gift_title, gift_note, starts_on, ends_on) values (v_season ->> 'id', p_item, v_title, case when v_title is null then null else v_note end, p_from, p_until)
    on conflict (season_id, item_id) do update set gift_title = excluded.gift_title, gift_note = excluded.gift_note, starts_on = excluded.starts_on, ends_on = excluded.ends_on;
  else
    delete from public.season_items where season_id = v_season ->> 'id' and item_id = p_item;
  end if;
  perform public.write_audit(v_biz, 'item_season_updated', 'item', p_item::text, jsonb_build_object('tagged', p_tagged, 'gift', v_title is not null, 'from', p_from, 'until', p_until));
  return public.seller_item_season(p_item);
end $$;

-- Admin (owner): list, save, switch on or off
create or replace function public.admin_seasons() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(array[]::text[]) then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'theme', s.theme, 'headline', s.headline, 'subline', s.subline,
    'startsOn', s.starts_on, 'endsOn', s.ends_on, 'enabled', s.enabled, 'live', s.enabled and public.season_today() between s.starts_on and s.ends_on,
    'tied', (select count(*) from public.season_items si where si.season_id = s.id)) order by s.starts_on)  from public.seasons s), '[]'::jsonb);
end $$;

create or replace function public.admin_season_save(p_id text, p_name text, p_headline text, p_subline text, p_starts_on date, p_ends_on date, p_enabled boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_reason text := public.content_guard(p_reason); v_old jsonb; v_new jsonb;
begin
  if p_ends_on is null or p_starts_on is null or p_ends_on < p_starts_on then raise exception 'invalid_dates' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'invalid_season_name' using errcode = 'P0001'; end if;
  if char_length(coalesce(p_headline, '')) > 80 or char_length(coalesce(p_subline, '')) > 200 then raise exception 'season_text_too_long' using errcode = 'P0001'; end if;
  select to_jsonb(s) into v_old from public.seasons s where s.id = p_id;
  if v_old is null then raise exception 'unknown_season' using errcode = 'P0001'; end if;
  if p_enabled and exists (select 1 from public.seasons o where o.enabled and o.id <> p_id and o.starts_on <= p_ends_on and o.ends_on >= p_starts_on) then
    raise exception 'season_overlap' using errcode = 'P0001';
  end if;
  update public.seasons set name = btrim(p_name), headline = btrim(coalesce(p_headline, '')), subline = btrim(coalesce(p_subline, '')),
    starts_on = p_starts_on, ends_on = p_ends_on, enabled = coalesce(p_enabled, false), updated_at = now() where id = p_id;
  select to_jsonb(s) into v_new from public.seasons s where s.id = p_id;
  -- Ending or switching a season off takes its ties away at once, not at the next visit
  delete from public.season_items si using public.seasons s where s.id = si.season_id and (s.ends_on < public.season_today() or not s.enabled);
  perform public.admin_audit_action('season.save', 'season', p_id, v_old, v_new, v_reason, null);
  return public.admin_seasons();
end $$;

-- Back to the default site: every season off
create or replace function public.admin_season_default(p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_reason text := public.content_guard(p_reason);
begin
  update public.seasons set enabled = false, updated_at = now() where enabled;
  delete from public.season_items;
  perform public.admin_audit_action('season.default', 'season', 'all', null, jsonb_build_object('enabled', false), v_reason, null);
  return public.admin_seasons();
end $$;

revoke all on function public.season_today(), public.season_live(), public.season_open(), public.season_picks(), public.season_item(uuid), public.season_tied_shop(uuid),
  public.seller_item_season(uuid), public.seller_set_item_season(uuid, boolean, text, text, date, date), public.admin_seasons(),
  public.admin_season_save(text, text, text, text, date, date, boolean, text), public.admin_season_default(text) from public, anon;
grant execute on function public.season_live(), public.season_picks(), public.season_item(uuid), public.season_tied_shop(uuid) to anon, authenticated, service_role;
grant execute on function public.season_today(), public.season_open(), public.seller_item_season(uuid), public.seller_set_item_season(uuid, boolean, text, text, date, date), public.admin_seasons(),
  public.admin_season_save(text, text, text, text, date, date, boolean, text), public.admin_season_default(text) to authenticated, service_role;
