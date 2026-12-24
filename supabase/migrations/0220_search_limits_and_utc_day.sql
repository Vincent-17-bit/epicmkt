-- 0220_search_limits_and_utc_day.sql
-- Trending for a worldwide site.
--
-- 1. log_search: much higher limits, and stricter filtering of what may be recorded.
--      per person   12 -> 40 searches a minute. A "person" is a salted hash of the network address, and many people share one address
--                   (mobile carriers, offices, schools), so 12 a minute silently dropped real searches.
--      whole site   300 -> 12,000 searches a minute, a safety valve only. It is checked on one call in ten, so a busy site pays a tenth of the cost.
--      filtered     anything that looks like an address (e-mail, link, a domain name, a short-link or chat-app link) or a phone / card number is
--                   never recorded. Before, "evil.com" passed: the dot was turned into a space BEFORE the check, leaving the harmless-looking "evil com".
-- 2. refresh_trending: a day is a UTC day, as the anonymous person-hash already was (it rotates at UTC midnight). It was Nairobi midnight,
--    three hours apart from the hash, and wrong for a site that is not only Kenyan. Day buckets already stored stay as they are.

create or replace function public.log_search(p_term text, p_county text default null) returns void
language plpgsql volatile security definer set search_path = public, extensions set statement_timeout = '2s' set timezone = 'UTC' as
$$
declare
  v_raw text := lower(btrim(coalesce(p_term, '')));
  v_term text;
  v_headers jsonb;
  v_ip text;
  v_client text;
begin
  -- Never recorded: links, addresses, domain names, short links, chat-app links, phone or card numbers. Checked on the raw text, before
  -- punctuation is tidied away.
  if v_raw ~ '[@\\]' or v_raw ~ '://' or v_raw ~ '(^|[^[:alnum:]])www[.]' or v_raw ~ '(^|[^[:alnum:]])https?([^[:alnum:]]|$)'
     or v_raw ~ '[[:alnum:]-]+[.](com|net|org|io|co|app|dev|xyz|info|biz|me|ly|link|shop|store|online|site|top|club|vip|cc|tk|ml|ga|cf|gq|ru|cn|uk|us|ke|ug|tz|rw|ng|za|in|de|fr|nl|ae|sa|eg|gh|et|zm|zw|br|mx|au|ca)([^[:alnum:]]|$)'
     or v_raw ~ '(^|[^[:alnum:]])(wa[.]me|t[.]me|bit[.]ly|tinyurl|goo[.]gl|api[.]whatsapp|telegram|discord[.]gg)'
     or v_raw ~ '([+]?[0-9][ .()-]?){7,}' then
    return;
  end if;
  v_term := btrim(regexp_replace(regexp_replace(translate(v_raw, '’‘', ''''''), '[.,+/()!?":;]+', ' ', 'g'), '\s+', ' ', 'g'));
  if char_length(v_term) < 2 or char_length(v_term) > 60
    or cardinality(string_to_array(v_term, ' ')) > 6
    or v_term !~ '^[[:alnum:] ''&-]+$'
    or v_term !~ '[[:alpha:]]' then
    return;
  end if;

  v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_ip := coalesce(
    nullif(btrim(v_headers ->> 'cf-connecting-ip'), ''),
    nullif(btrim(v_headers ->> 'x-real-ip'), ''),
    nullif(btrim(split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
    'ua:' || coalesce(v_headers ->> 'user-agent', '') || '|' || coalesce(v_headers ->> 'accept-language', '')
  );

  v_client := encode(digest((select salt from public.search_salt limit 1) || ':' || current_date::text || ':' || v_ip, 'sha256'), 'hex');

  if (select count(*) from public.search_events where client_hash = v_client and at > now() - interval '1 minute') >= 40 then
    return;
  end if;
  if random() < 0.1 and (select count(*) from (select 1 from public.search_events where at > now() - interval '1 minute' limit 12000) x) >= 12000 then
    return;
  end if;

  insert into public.search_events (term, client_hash, bucket, county)
  values (v_term, v_client, floor(extract(epoch from now()) / 3600)::bigint, null)
  on conflict do nothing;

  if random() < 0.01 then
    delete from public.search_events
    where id in (select id from public.search_events where at < now() - interval '2 days' order by at limit 5000);
  end if;
exception when others then
  raise warning 'log_search failed: % (%)', sqlerrm, sqlstate;
  return;
end $$;
revoke all on function public.log_search(text, text) from public;
grant execute on function public.log_search(text, text) to anon, authenticated, service_role;

-- Terms already recorded that look like an address or a number are removed from the raw events, so they cannot be ranked.
delete from public.search_events
where term ~ '(^|[^[:alnum:]])(www|https?)([^[:alnum:]]|$)'
   or term ~ '[[:alnum:]-]+[.](com|net|org|io|co|app|dev|xyz|info|biz|me|ly|link|shop|store|online|site|top|club|vip|cc|tk|ml|ga|cf|gq|ru|cn|uk|us|ke|ug|tz|rw|ng|za|in|de|fr|nl|ae|sa|eg|gh|et|zm|zw|br|mx|au|ca)([^[:alnum:]]|$)'
   or term ~ '([+]?[0-9][ .()-]?){7,}';

create or replace function public.refresh_trending() returns void
language plpgsql volatile security definer set search_path = public, extensions set statement_timeout = '90s' as
$$
declare
  s public.trending_settings;
  v_today date := (now() at time zone 'UTC')::date;
  v_from timestamptz := (((now() at time zone 'UTC')::date - 2)::timestamp at time zone 'UTC');
  v_traffic integer;
  v_min integer;
  w1 integer;
  w2 integer;
  w3 integer;
  v_win integer;
  v_leader text;
begin
  select * into s from public.trending_settings limit 1;
  select count(distinct client_hash) into v_traffic from public.search_events where at > now() - interval '48 hours';
  v_min := least(s.min_people_cap, greatest(s.min_people, ceil(coalesce(v_traffic, 0) * s.min_people_pct)::integer));
  w3 := least(greatest(s.popular_max_days, s.popular_mid_days, s.popular_days), s.keep_days);
  w2 := least(greatest(s.popular_mid_days, s.popular_days), w3);
  w1 := least(s.popular_days, w2);

  drop table if exists t_ev, t_cand, t_res, t_r24;

  create temp table t_ev on commit drop as
    select (e.at at time zone 'UTC')::date as day, e.client_hash,
           public.search_group_key(l.label) as key, l.label
    from public.search_events e
    cross join lateral (select public.search_canon_label(e.term) as label) l
    where e.at >= v_from;
  delete from t_ev where key = '';

  insert into public.search_term_daily (day, term, scope, label, people)
  select day, key, '*', mode() within group (order by label), count(distinct client_hash) from t_ev group by day, key
  on conflict (day, scope, term) do update
    set people = greatest(public.search_term_daily.people, excluded.people), label = excluded.label;

  delete from public.search_term_daily where day < v_today - s.keep_days;

  create temp table t_cand on commit drop as
  with pop as (
    select d.scope, d.term as key, (array_agg(d.label order by d.people desc, d.day desc))[1] as label,
           coalesce(sum(d.people) filter (where d.day > v_today - w1), 0)::integer as p1,
           coalesce(sum(d.people) filter (where d.day > v_today - w2), 0)::integer as p2,
           sum(d.people)::integer as p3,
           coalesce(sum(d.people * d.w) filter (where d.day > v_today - w1), 0) as s1,
           coalesce(sum(d.people * d.w) filter (where d.day > v_today - w2), 0) as s2,
           sum(d.people * d.w) as s3
    from (
      select t.*, case when s.popular_half_life > 0 then power(0.5::numeric, (v_today - t.day)::numeric / s.popular_half_life) else 1 end as w
      from public.search_term_daily t
      where t.scope = '*' and t.day > v_today - w3 and t.day <= v_today
    ) d
    group by d.scope, d.term
  ), r24 as (
    select scope, key, count(distinct client_hash)::integer as people, count(distinct (client_hash, bucket))::integer as searches,
           mode() within group (order by label) as label
    from (
      select '*' as scope, public.search_group_key(l.label) as key, e.client_hash, e.bucket, l.label
      from public.search_events e cross join lateral (select public.search_canon_label(e.term) as label) l
      where e.at > now() - interval '24 hours'
    ) x where key <> '' group by scope, key
  ), base as (
    select scope, term as key, sum(people)::numeric / 7.0 as per_day
    from public.search_term_daily where scope = '*' and day between v_today - 7 and v_today - 1 group by scope, term
  )
  select 'popular'::text as list, p.scope, p.key, p.label, p.p3 as people, null::numeric as ratio,
         p.p1, p.p2, p.p3, p.s1, p.s2, p.s3, null::integer as searches
  from pop p where p.p3 >= v_min
  union all
  select 'rising', r.scope, r.key, r.label, r.people, round(r.people / greatest(coalesce(b.per_day, 0), 1.0), 2),
         null::integer, null::integer, null::integer, null::numeric, null::numeric, null::numeric, r.searches
  from r24 r left join base b on b.scope = r.scope and b.key = r.key
  where r.people >= v_min;

  delete from t_cand c where exists (select 1 from public.search_blocklist b where position(b.term in c.label) > 0 or position(b.term in c.key) > 0);
  delete from t_cand where key = '';

  create temp table t_res on commit drop as
  select k.key, k.label, r.*
  from (select distinct on (key) key, label from t_cand order by key, people desc) k
  cross join lateral public.search_trending_resolve(k.label) r;

  select c.key into v_leader
  from t_cand c join t_res r on r.key = c.key
  where c.list = 'rising'
  order by c.searches desc, c.people desc, coalesce(c.ratio, 0) desc, c.label
  limit 1;

  delete from t_cand c where c.list = 'rising' and c.key is distinct from v_leader and coalesce(c.ratio, 0) < s.rising_min_ratio;

  select case when x.n1 >= s.popular_target then w1 when x.n2 >= s.popular_target then w2 else w3 end into v_win
  from (
    select count(*) filter (where c.p1 >= v_min) as n1, count(*) filter (where c.p2 >= v_min) as n2
    from (select distinct on (key) * from t_cand where list = 'popular' order by key) c
    join t_res r on r.key = c.key
  ) x;

  create temp table t_r24 on commit drop as
  select public.search_group_key(l.label) as key, count(distinct e.client_hash)::integer as people
  from public.search_events e cross join lateral (select public.search_canon_label(e.term) as label) l
  where e.at > now() - interval '24 hours'
  group by 1;

  delete from public.search_trending;

  insert into public.search_trending (list, scope, rank, term, label, kind, name, people, ratio, hot, pinned, item_id, slug, image, price, window_days)
  select list, scope, row_number() over (partition by list, scope order by sortv desc, recent desc, label) as rank,
         key, label, kind, name, people, ratio, hot, false, item_id, slug, image, price, case when list = 'popular' then v_win end
  from (
    select c.list, c.scope, c.key, c.label, r.kind, r.name, r.item_id, r.slug, r.image, r.price, c.ratio,
           case when c.list = 'popular' then case v_win when w1 then c.p1 when w2 then c.p2 else c.p3 end else c.people end as people,
           (c.list = 'popular' and exists (select 1 from t_cand x where x.list = 'rising' and x.scope = c.scope and x.key = c.key)) as hot,
           round(case
             when c.list = 'rising' and c.key = v_leader then 1000000000000::numeric
             when c.list = 'rising' then coalesce(c.ratio, 0) * 1000 + c.people
             when s.popular_half_life > 0 then case v_win when w1 then c.s1 when w2 then c.s2 else c.s3 end
             else (case v_win when w1 then c.p1 when w2 then c.p2 else c.p3 end)::numeric
           end, 6) as sortv,
           coalesce((select x.people from t_r24 x where x.key = c.key), 0) as recent
    from (select distinct on (list, scope, key) * from t_cand order by list, scope, key, people desc) c
    join t_res r on r.key = c.key
    where c.list = 'rising' or (case v_win when w1 then c.p1 when w2 then c.p2 else c.p3 end) >= v_min
  ) q;

  delete from public.search_trending where rank > 20;
  update public.trending_settings set last_run_at = now();
end $$;
revoke all on function public.refresh_trending() from public, anon, authenticated;
grant execute on function public.refresh_trending() to service_role;
