-- 0187_items_search_doc_v2_idx.sql
-- Full-text index on public.item_search_doc_v2 (0186). CONCURRENTLY, so this file holds this one statement (see 0129 for an
-- interrupted build).
create index concurrently if not exists items_search_doc_v2_idx on public.items using gin (public.item_search_doc_v2(name, brand, section, short_description, specs, highlights));
