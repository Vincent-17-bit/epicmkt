create or replace function public.search_items_by_image_ranked(
  p_embedding extensions.vector(512),
  p_limit int default 48,
  p_min real default 0.5,
  p_margin real default 0.06,
  p_text_weight real default 0,
  p_model text default null,
  p_type_boost real default 0,
  p_variant_margin real default 0.04
)
returns jsonb
language sql
stable
set search_path = public, extensions
as $$
  with r as materialized (
    select s.*, row_number() over () as n
    from public.search_items_by_image(p_embedding, p_limit, p_min, p_margin, p_text_weight, p_model, p_type_boost, p_variant_margin) s
  )
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(to_jsonb(r) - 'n' order by r.n) from r), '[]'::jsonb),
    'hints', public.image_search_hints(p_embedding, coalesce((select array_agg(r.item_id order by r.n) from r), '{}'::uuid[]), 3, p_model)
  );
$$;

revoke all on function public.search_items_by_image_ranked(extensions.vector, int, real, real, real, text, real, real) from public;
grant execute on function public.search_items_by_image_ranked(extensions.vector, int, real, real, real, text, real, real) to anon, authenticated, service_role;
