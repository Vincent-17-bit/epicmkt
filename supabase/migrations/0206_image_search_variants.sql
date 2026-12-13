alter table public.item_image_embeddings add column if not exists variant_id uuid references public.item_variants(id) on delete set null;
create index if not exists item_image_embeddings_variant_idx on public.item_image_embeddings (item_id, variant_id) where variant_id is not null;

update public.item_image_embeddings e
set variant_id = x.variant_id
from (
  select m.item_id, m.path, (array_agg(v.id))[1] as variant_id
  from public.item_media m
  join public.item_variants v on v.item_id = m.item_id and m.id = any (v.media_ids)
  group by m.item_id, m.path
  having count(*) = 1
) x
where e.item_id = x.item_id and e.image_path = x.path and e.variant_id is null;

drop function if exists public.items_missing_embeddings(text, int);

create or replace function public.items_missing_embeddings(p_model text, p_limit int default 200)
returns table (item_id uuid, image_path text, variant_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select i.id, m.path, m.variant_id
  from public.items i
  join lateral (
    select r.path, r.variant_id
    from (
      select m2.path,
        row_number() over (order by m2.sort, m2.created_at, m2.id) as pos,
        exists (select 1 from public.item_variants v where v.item_id = m2.item_id and m2.id = any (v.media_ids)) as variant,
        (
          select case when count(*) = 1 then (array_agg(v.id))[1] end
          from public.item_variants v
          where v.item_id = m2.item_id and m2.id = any (v.media_ids)
        ) as variant_id
      from public.item_media m2
      where m2.item_id = i.id and m2.kind = 'image'
    ) r
    order by (r.pos <= 4) desc, r.variant desc, r.pos
    limit 8
  ) m on true
  where i.visible and not i.draft
    and not exists (
      select 1 from public.item_image_embeddings e
      where e.item_id = i.id and e.image_path = m.path and e.model = p_model
        and e.variant_id is not distinct from m.variant_id
    )
  limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

revoke all on function public.items_missing_embeddings(text, int) from public, anon, authenticated;
grant execute on function public.items_missing_embeddings(text, int) to service_role;

drop function if exists public.search_items_by_image(extensions.vector, int, real, real, real, text, real);

create or replace function public.search_items_by_image(
  p_embedding extensions.vector(512),
  p_limit int default 48,
  p_min real default 0.5,
  p_margin real default 0.06,
  p_text_weight real default 0,
  p_model text default null,
  p_type_boost real default 0,
  p_variant_margin real default 0.04
)
returns table (item_id uuid, similarity real, type_id text, type_name text, restricted boolean, variant_id uuid, variant_param text)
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
  ), kept as (
    select s.item_id, s.score, s.product_type_id, s.type_name, s.restricted
    from scored s, top t
    where s.image_sim >= p_min and s.score >= t.score - greatest(coalesce(p_margin, 0.06), 0)
    order by s.score desc
    limit greatest(1, least(coalesce(p_limit, 48), 100))
  ), vsim as (
    select e.item_id, e.variant_id, max(1 - (e.embedding <=> p_embedding)) as sim
    from public.item_image_embeddings e
    where e.variant_id is not null and e.item_id in (select k.item_id from kept k)
    group by e.item_id, e.variant_id
  ), vrank as (
    select v.item_id, v.variant_id, v.sim,
      row_number() over (partition by v.item_id order by v.sim desc, v.variant_id) as rn,
      lead(v.sim) over (partition by v.item_id order by v.sim desc, v.variant_id) as next_sim
    from vsim v
  ), vpick as (
    select r.item_id, r.variant_id
    from vrank r
    where r.rn = 1 and r.next_sim is not null
      and r.sim - r.next_sim >= least(1, greatest(coalesce(p_variant_margin, 0.04), 0))
  )
  select k.item_id, k.score::real, k.product_type_id, k.type_name, k.restricted,
    case when k.restricted then null else vp.variant_id end,
    case when k.restricted or vp.variant_id is null then null else (
      select string_agg(split_part(part, '=', 2), '.' order by ord)
      from public.item_variants iv, unnest(string_to_array(iv.combo_key, '|')) with ordinality as t(part, ord)
      where iv.id = vp.variant_id
    ) end
  from kept k
  left join vpick vp on vp.item_id = k.item_id
  order by k.score desc;
$$;

revoke all on function public.search_items_by_image(extensions.vector, int, real, real, real, text, real, real) from public;
grant execute on function public.search_items_by_image(extensions.vector, int, real, real, real, text, real, real) to anon, authenticated, service_role;
