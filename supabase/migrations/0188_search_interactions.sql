-- 0185_search_interactions.sql
-- A search, the results opened from it and the contacts that followed, tied together by one short random searchId.
--
-- Until now the app logged product_search / product_search_open / chat_seller_click in an in-memory store only: nothing reached the
-- database, and no row said which query produced a click, at what position, out of how many results. This adds:
--
--   search_interactions       one row per (search, kind, item, anonymous client): kind is search | open | view | chat | visit.
--                             Holds the normalised query (<= 80 chars), position, result count, page, sort, whether the words were
--                             corrected and, on the search row, up to 48 shown item ids. Raw rows are kept 90 days.
--   log_search_interaction()  what the customer app calls. Validates, de-duplicates, rate-limits (120 rows a minute per client,
--                             6000 a minute overall) and never raises.
--   search_query_item_stats   the aggregate for later ranking use: per query and item, impressions (searches that showed it),
--                             opens and contacts (chat or visit), each counted once per search.
--
-- Ranking does NOT read any of this yet.
--
-- Privacy (same rules as 0039 search_events and 0082 business_events): no account, no address, no device id. The only identifier
-- is sha256(salt : purpose : UTC day : IP), salted per purpose so it cannot be joined to search_events or business_events, and it
-- changes every day. A query that is empty, reads as a phone number, an email or a coordinate pair is not stored at all. Rows with
-- no address header are dropped, as log_search does. item_id is a plain uuid with no foreign key: deleting an item does not
-- rewrite what shoppers did.
-- Additive; safe to run again.

create table if not exists public.search_interactions (
  id bigint generated always as identity primary key,
  search_id text not null check (search_id ~ '^[a-z0-9]{6,16}$'),
  kind text not null check (kind in ('search', 'open', 'view', 'chat', 'visit')),
  query_key text not null check (char_length(query_key) between 1 and 80),
  item_id uuid,
  position integer check (position is null or position >= 1),
  result_count integer check (result_count is null or result_count >= 0),
  page integer check (page is null or page >= 1),
  sort text check (sort is null or char_length(sort) <= 24),
  corrected boolean not null default false,
  shown uuid[] check (shown is null or cardinality(shown) <= 48),
  client_hash text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists search_interactions_dedupe_idx
  on public.search_interactions (search_id, kind, coalesce(item_id, '00000000-0000-0000-0000-000000000000'::uuid), client_hash);
create index if not exists search_interactions_query_item_idx on public.search_interactions (query_key, item_id);
create index if not exists search_interactions_created_idx on public.search_interactions (created_at);
create index if not exists search_interactions_client_idx on public.search_interactions (client_hash, created_at desc);

alter table public.search_interactions enable row level security;
revoke all on public.search_interactions from public, anon, authenticated;
grant all on public.search_interactions to service_role;

create or replace function public.log_search_interaction(
  p_kind text, p_search_id text, p_query text, p_item_id uuid default null, p_position integer default null,
  p_result_count integer default null, p_page integer default null, p_sort text default null, p_corrected boolean default false,
  p_shown uuid[] default null
) returns void
language plpgsql volatile security definer set search_path = public, extensions set statement_timeout = '2s' as
$$
declare
  v_headers jsonb;
  v_ip text;
  v_client text;
  v_query text;
  v_raw text := btrim(coalesce(p_query, ''));
  c_zero constant uuid := '00000000-0000-0000-0000-000000000000';
begin
  if p_kind is null or p_kind not in ('search', 'open', 'view', 'chat', 'visit') then return; end if;
  if p_search_id is null or p_search_id !~ '^[a-z0-9]{6,16}$' then return; end if;

  -- Nothing personal and nothing empty: a phone number, an email or a coordinate pair is not a query.
  if v_raw = '' or v_raw ~ '\S+@\S+\.\S+' or v_raw ~ '-?\d{1,3}\.\d{3,}\s*[,;/\s]\s*-?\d{1,3}\.\d{3,}'
     or (v_raw ~ '^[0-9[:space:]()+-]+$' and length(regexp_replace(v_raw, '\D', '', 'g')) >= 7) then
    return;
  end if;
  v_query := left(public.search_key(left(v_raw, 80)), 80);
  if v_query is null or v_query = '' then return; end if;

  v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_ip := coalesce(nullif(btrim(v_headers ->> 'cf-connecting-ip'), ''), nullif(btrim(v_headers ->> 'x-real-ip'), ''));
  if v_ip is null then return; end if;

  if p_item_id is not null and not exists (select 1 from public.items i where i.id = p_item_id) then return; end if;
  if p_kind <> 'search' and p_item_id is null then return; end if;

  v_client := encode(digest((select salt from public.search_salt limit 1) || ':interaction:' || (now() at time zone 'UTC')::date::text || ':' || v_ip, 'sha256'), 'hex');

  if (select count(*) from public.search_interactions where client_hash = v_client and created_at > now() - interval '1 minute') >= 120 then return; end if;
  if (select count(*) from public.search_interactions where created_at > now() - interval '1 minute') >= 6000 then return; end if;

  insert into public.search_interactions (search_id, kind, query_key, item_id, position, result_count, page, sort, corrected, shown, client_hash)
  values (
    p_search_id, p_kind, v_query, case when p_kind = 'search' then null else p_item_id end,
    case when p_position >= 1 then least(p_position, 100000) end,
    case when p_result_count >= 0 then least(p_result_count, 10000000) end,
    case when p_page >= 1 then least(p_page, 10000) end,
    nullif(left(btrim(coalesce(p_sort, '')), 24), ''), coalesce(p_corrected, false),
    case when p_kind = 'search' and p_shown is not null then p_shown[1:48] end,
    v_client
  )
  on conflict do nothing;

  if random() < 0.01 then
    delete from public.search_interactions
    where id in (select id from public.search_interactions where created_at < now() - interval '90 days' order by created_at limit 5000);
  end if;
exception when others then
  return;
end $$;
revoke all on function public.log_search_interaction(text, text, text, uuid, integer, integer, integer, text, boolean, uuid[]) from public;
grant execute on function public.log_search_interaction(text, text, text, uuid, integer, integer, integer, text, boolean, uuid[]) to anon, authenticated, service_role;

-- Per query and item: how many searches showed it, how many opened it, how many led to a contact (a chat or a visit). A search that
-- opened an item twice counts once; so does one that tapped chat and visit. Read by the service role only, for later ranking work.
create or replace view public.search_query_item_stats as
select x.query_key, x.item_id,
       count(distinct x.search_id) filter (where x.what = 'impression')::bigint as impressions,
       count(distinct x.search_id) filter (where x.what = 'open')::bigint as opens,
       count(distinct x.search_id) filter (where x.what = 'contact')::bigint as contacts
from (
  select s.query_key, s.search_id, u.item_id, 'impression'::text as what
  from public.search_interactions s, lateral unnest(s.shown) as u(item_id)
  where s.kind = 'search'
  union all
  select i.query_key, i.search_id, i.item_id, case when i.kind = 'open' then 'open' when i.kind in ('chat', 'visit') then 'contact' else 'view' end
  from public.search_interactions i
  where i.kind <> 'search' and i.item_id is not null
) x
group by x.query_key, x.item_id;
revoke all on public.search_query_item_stats from public, anon, authenticated;
grant select on public.search_query_item_stats to service_role;
