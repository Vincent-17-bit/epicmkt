drop function if exists public.search_items_by_image(extensions.vector, int, real);

create or replace function public.search_items_by_image(p_embedding extensions.vector(512), p_limit int default 48, p_min real default 0.5, p_margin real default 0.06)
returns table (item_id uuid, similarity real)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with near as (
    select e.item_id, 1 - (e.embedding <=> p_embedding) as sim
    from public.item_image_embeddings e
    order by e.embedding <=> p_embedding
    limit greatest(1, least(coalesce(p_limit, 48), 100)) * 4
  ), best as (
    select n.item_id, max(n.sim) as sim
    from near n
    join public.public_items pi on pi.id = n.item_id
    group by n.item_id
  ), top as (
    select max(sim) as sim from best
  )
  select b.item_id, b.sim::real
  from best b, top t
  where b.sim >= p_min and b.sim >= t.sim - greatest(coalesce(p_margin, 0.06), 0)
  order by b.sim desc
  limit greatest(1, least(coalesce(p_limit, 48), 100));
$$;

revoke all on function public.search_items_by_image(extensions.vector, int, real, real) from public;
grant execute on function public.search_items_by_image(extensions.vector, int, real, real) to anon, authenticated, service_role;
