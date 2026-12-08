-- 0189_search_recall.sql
-- The database search now finds items by their description and specs, understands synonyms, and ranks by where the words are found.
--
--   * search_tsquery_v2: each word is a group "word:* | synonym:* ..." (at most 3 synonyms from search_word_synonyms, 0188; a synonym may be
--     two words, both required); the groups are ANDed as before. Without rows in search_word_synonyms it is exactly the old query.
--   * search_item_ids ranks in tiers that no later score can reorder:
--       3  every word is in the name, brand or section
--       2  every word, or a synonym of it, is in the name, brand or section
--       1  the match needs the description, specs or highlights
--     inside a tier: the old name-phrase score, then ts_rank_cd (weights name 1.0, brand and section 0.4, short description 0.1),
--     then newer. So a description-only hit never outranks a name match, and an exact word always outranks its synonym.
--     The tier is decided with plain text tests and ts_rank_cd runs only on the leading 2 x limit rows: building the full
--     document (specs, highlights) for every match cost about 0.5 ms a row and made broad searches 30 times slower.
--   * Nothing found: the most common word (the least informative) is dropped once, then spelling is corrected, as before.
-- It reads the index of 0187; the old index (0130) is dropped in a later migration once this has run in production.

create or replace function public.search_tsquery_v2(p_tokens text[], p_expand boolean default true, p_weights text default '') returns tsquery
language sql stable security definer set search_path = public, pg_temp as $$
  select case when coalesce(cardinality(p_tokens), 0) = 0 then null
    else to_tsquery('simple'::regconfig, array_to_string(array(
      select '(' || quote_literal(u.t) || ':*' || p_weights
          || case when p_expand then coalesce((
               select string_agg(' | (' || (select string_agg(quote_literal(w) || ':*' || p_weights, ' & ') from unnest(string_to_array(s.to_word, ' ')) w) || ')', '')
               from (select y.to_word from public.search_word_synonyms y where y.from_word = u.t order by y.weight desc, y.to_word limit 3) s), '')
             else '' end
          || ')'
      from unnest(p_tokens) with ordinality as u(t, n)
      order by u.n), ' & '))
  end
$$;

create or replace function public.search_item_ids(p_tokens text[], p_limit integer, out ids uuid[], out seen integer)
language plpgsql stable security definer set search_path = public, extensions set statement_timeout = '5s' as $$
declare
  v_query tsquery := public.search_tsquery_v2(p_tokens, true);
  v_phrase text := array_to_string(p_tokens, ' ');
  v_keep integer := least(greatest(coalesce(p_limit, 1000), 1) * 2, 6000);
begin
  ids := '{}';
  seen := 0;
  if v_query is null then
    return;
  end if;
  with groups as materialized (
    select u.n,
           array['% ' || u.t || '%'] as own,
           array['% ' || u.t || '%'] || coalesce(array(select '% ' || y.to_word || '%' from public.search_word_synonyms y where y.from_word = u.t order by y.weight desc, y.to_word limit 3), '{}') as alike
    from unnest(p_tokens) with ordinality as u(t, n)
  ), m as materialized (
    select i.id, i.business_id, i.created_at, i.name, i.brand, i.section, i.short_description
    from public.items i
    where public.item_search_doc_v2(i.name, i.brand, i.section, i.short_description, i.specs, i.highlights) @@ v_query
      and public.item_is_public(i.visible, i.draft, i.hidden_by_admin, i.removed_by_admin, i.availability)
    limit 20000
  ), shops as materialized (
    select b.id from public.businesses b where public.business_is_visible(b)
  ), hits as (
    select m.*, ' ' || public.search_key(m.name) as name_key
    from m
    join shops on shops.id = m.business_id
    limit 10000
  ), scored as (
    select h.*,
           case when (select bool_and(h.name_key like any (g.own)) from groups g) then 3
                when (select bool_and((h.name_key || ' ' || public.search_key(coalesce(h.brand, '') || ' ' || coalesce(h.section, ''))) like any (g.own)) from groups g) then 3
                when (select bool_and(h.name_key like any (g.alike)) from groups g) then 2
                when (select bool_and((h.name_key || ' ' || public.search_key(coalesce(h.brand, '') || ' ' || coalesce(h.section, ''))) like any (g.alike)) from groups g) then 2
                else 1 end as tier,
           (case when h.name_key = ' ' || v_phrase then 6
                 when h.name_key like ' ' || v_phrase || '%' then 4
                 when h.name_key || ' ' like '% ' || v_phrase || ' %' then 3
                 when h.name_key like '%' || v_phrase || '%' then 2
                 else 0 end)
           + 2.0 * (select count(*) from unnest(p_tokens) t where h.name_key like '% ' || t || '%') / greatest(cardinality(p_tokens), 1) as score,
           count(*) over () as total
    from hits h
  ), lead as (
    select s.* from scored s order by s.tier desc, s.score desc, s.created_at desc, s.id limit v_keep
  )
  select coalesce(array_agg(l.id order by l.tier desc, l.score desc,
                            ts_rank_cd('{0.05, 0.1, 0.4, 1.0}'::float4[], setweight(to_tsvector('simple'::regconfig, l.name_key), 'A') || setweight(to_tsvector('simple'::regconfig, public.search_key(coalesce(l.brand, '') || ' ' || coalesce(l.section, ''))), 'B') || setweight(to_tsvector('simple'::regconfig, public.search_key(l.short_description)), 'C'), v_query, 32) desc,
                            l.created_at desc, l.id), '{}'),
         coalesce(max(l.total), 0)
  into ids, seen
  from lead l;
  ids := coalesce(ids[1:greatest(coalesce(p_limit, 1000), 1)], '{}');
end $$;

create or replace function public.search_product_candidates(p_query text, p_limit integer default 600) returns jsonb
language plpgsql stable security definer set search_path = public, extensions set statement_timeout = '6s' as $$
declare
  v_tokens text[] := public.search_query_tokens(p_query);
  v_limit integer := least(greatest(coalesce(p_limit, 600), 1), 3000);
  v_ids uuid[];
  v_seen integer;
  v_fixed text[];
  v_corrected text := null;
  v_dropped text := null;
  v_rest text[];
begin
  if cardinality(v_tokens) = 0 then
    return jsonb_build_object('items', '[]'::jsonb, 'businesses', '[]'::jsonb, 'facts', '{}'::jsonb, 'matched', 0, 'truncated', false, 'corrected', null, 'dropped', null);
  end if;
  select r.ids, r.seen into v_ids, v_seen from public.search_item_ids(v_tokens, v_limit) r;
  if v_seen = 0 and cardinality(v_tokens) > 1 then
    -- The most common word says least about what the shopper wants: the word the most products carry, else the shortest.
    select u.t into v_dropped
    from unnest(v_tokens) with ordinality as u(t, n)
    left join public.search_terms s on s.kind = 'phrase' and s.key = u.t
    order by coalesce(s.weight, 0) desc, char_length(u.t), u.n desc
    limit 1;
    select coalesce(array_agg(u.t order by u.n), '{}') into v_rest from unnest(v_tokens) with ordinality as u(t, n) where u.t is distinct from v_dropped;
    select r.ids, r.seen into v_ids, v_seen from public.search_item_ids(v_rest, v_limit) r;
    if v_seen = 0 then
      v_dropped := null;
    end if;
  end if;
  if v_seen = 0 then
    v_fixed := public.search_correct_words(v_tokens);
    if v_fixed is distinct from v_tokens then
      select r.ids, r.seen into v_ids, v_seen from public.search_item_ids(v_fixed, v_limit) r;
      if v_seen > 0 then
        v_corrected := array_to_string(v_fixed, ' ');
      end if;
    end if;
  end if;
  return public.products_by_ids(v_ids)
    || jsonb_build_object('matched', v_seen, 'truncated', v_seen >= 10000, 'corrected', v_corrected, 'dropped', v_dropped);
end $$;

revoke all on function public.search_tsquery_v2(text[], boolean, text) from public;
