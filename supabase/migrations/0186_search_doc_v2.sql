-- 0186_search_doc_v2.sql
-- What an item is found by, version 2: name (weight A), brand and section (B), short description (C), spec values and highlights (D),
-- so a word that only the description or the specs carry still finds the item. Built from item_search_facts (0127), which already
-- caps what it reads (24 specs, 6 highlights, 200 characters), so the document stays small. The old item_search_doc and its index
-- (0130) stay until search_item_ids has run on the new one in production (see 0189).
create or replace function public.item_search_doc_v2(p_name text, p_brand text, p_section text, p_short text, p_specs jsonb, p_highlights jsonb) returns tsvector
language sql immutable parallel safe security definer set search_path = public as $$
  select public.item_search_doc(p_name, p_brand, p_section)
      || setweight(to_tsvector('simple'::regconfig, public.search_key(x.f ->> 'shortDescription')), 'C')
      || setweight(to_tsvector('simple'::regconfig, public.search_key(
           coalesce((select string_agg(e ->> 'value', ' ') from jsonb_array_elements(coalesce(x.f -> 'specs', '[]'::jsonb)) e), '')
           || ' ' || coalesce((select string_agg(h, ' ') from jsonb_array_elements_text(coalesce(x.f -> 'highlights', '[]'::jsonb)) h), ''))), 'D')
  from (select public.item_search_facts(p_specs, p_highlights, p_short, null) as f) x
$$;

revoke all on function public.item_search_doc_v2(text, text, text, text, jsonb, jsonb) from public;
grant execute on function public.item_search_doc_v2(text, text, text, text, jsonb, jsonb) to anon, authenticated, service_role;
