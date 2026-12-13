alter table public.product_types add column if not exists photo_match_restricted boolean not null default false;
alter table public.categories add column if not exists photo_match_restricted boolean not null default false;

update public.product_types
set photo_match_restricted = true
where coalesce(name, '') ~* '(pharmac|chemist|medicine|drug|tablet|capsule|syrup|ointment|vitamin|supplement|first aid)';

update public.categories
set photo_match_restricted = true
where (name || ' ' || id) ~* '(pharmac|chemist|medicine|drug|tablet|capsule|syrup|ointment|vitamin|supplement|first aid)';

drop function if exists public.search_items_by_image(extensions.vector, int, real, real, real, text, real);

create or replace function public.search_items_by_image(
  p_embedding extensions.vector(512),
  p_limit int default 48,
  p_min real default 0.5,
  p_margin real default 0.06,
  p_text_weight real default 0,
  p_model text default null,
  p_type_boost real default 0
)
returns table (item_id uuid, similarity real, type_id text, type_name text, restricted boolean)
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
  ), kinds as (
    select t.product_type_id, 1 - (t.embedding <=> p_embedding) as cos
    from public.product_type_text_embeddings t
    join public.product_types pt on pt.id = t.product_type_id and pt.active
    where p_model is null or t.model = p_model
  ), odds as (
    select k.product_type_id, exp(100 * (k.cos - max(k.cos) over ())) as e
    from kinds k
  ), prob as (
    select o.product_type_id, o.e / sum(o.e) over () as p
    from odds o
  ), scored as (
    select b.item_id, b.sim as image_sim, it.product_type_id, pt.name as type_name,
      (coalesce(pt.photo_match_restricted, false) or coalesce(c.photo_match_restricted, false)) as restricted,
      least(1, (1 - w.v) * b.sim + w.v * coalesce(1 - (t.embedding <=> p_embedding), b.sim) + w.boost * coalesce(pr.p, 0)) as score
    from best b
    join public.items it on it.id = b.item_id
    left join public.product_types pt on pt.id = it.product_type_id
    left join public.businesses bz on bz.id = it.business_id
    left join public.categories c on c.id = bz.category_id
    left join prob pr on pr.product_type_id = it.product_type_id
    cross join (
      select least(1, greatest(coalesce(p_text_weight, 0), 0)) as v,
             least(0.5, greatest(coalesce(p_type_boost, 0), 0)) as boost
    ) w
    left join public.item_text_embeddings t
      on t.item_id = b.item_id and (p_model is null or t.model = p_model)
  ), top as (
    select max(score) as score from scored
  )
  select s.item_id, s.score::real, s.product_type_id, s.type_name, s.restricted
  from scored s, top t
  where s.image_sim >= p_min and s.score >= t.score - greatest(coalesce(p_margin, 0.06), 0)
  order by s.score desc
  limit greatest(1, least(coalesce(p_limit, 48), 100));
$$;

revoke all on function public.search_items_by_image(extensions.vector, int, real, real, real, text, real) from public;
grant execute on function public.search_items_by_image(extensions.vector, int, real, real, real, text, real) to anon, authenticated, service_role;
