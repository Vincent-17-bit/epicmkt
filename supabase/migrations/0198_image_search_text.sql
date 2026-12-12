create table if not exists public.item_text_embeddings (
  item_id uuid primary key references public.items(id) on delete cascade,
  model text not null,
  source_hash text not null,
  embedding extensions.vector(512) not null,
  created_at timestamptz not null default now()
);

alter table public.item_text_embeddings enable row level security;
revoke all on public.item_text_embeddings from public, anon, authenticated;
grant all on public.item_text_embeddings to service_role;

create or replace function public.items_missing_text(p_model text, p_limit int default 200)
returns table (item_id uuid, name text, brand text, category text, variants text[], source_hash text)
language sql
stable
security definer
set search_path = public
as $$
  with src as (
    select i.id as item_id, i.name, i.brand, c.name as category,
      coalesce((
        select array_agg(distinct x.val order by x.val)
        from public.item_variants v, jsonb_each_text(v.choice) x(key, val)
        where v.item_id = i.id
      ), '{}'::text[]) as variants
    from public.items i
    join public.businesses b on b.id = i.business_id
    left join public.categories c on c.id = b.category_id
    where i.visible and not i.draft
  ), hashed as (
    select s.*, md5(concat_ws('|', s.name, s.brand, s.category, array_to_string(s.variants, ','))) as source_hash
    from src s
  )
  select h.item_id, h.name, h.brand, h.category, h.variants, h.source_hash
  from hashed h
  where not exists (
    select 1 from public.item_text_embeddings t
    where t.item_id = h.item_id and t.model = p_model and t.source_hash = h.source_hash
  )
  limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

revoke all on function public.items_missing_text(text, int) from public, anon, authenticated;
grant execute on function public.items_missing_text(text, int) to service_role;

drop function if exists public.search_items_by_image(extensions.vector, int, real, real);

create or replace function public.search_items_by_image(
  p_embedding extensions.vector(512),
  p_limit int default 48,
  p_min real default 0.5,
  p_margin real default 0.06,
  p_text_weight real default 0,
  p_model text default null
)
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
  ), scored as (
    select b.item_id, b.sim as image_sim,
      (1 - w.v) * b.sim + w.v * coalesce(1 - (t.embedding <=> p_embedding), b.sim) as score
    from best b
    cross join (select least(1, greatest(coalesce(p_text_weight, 0), 0)) as v) w
    left join public.item_text_embeddings t
      on t.item_id = b.item_id and (p_model is null or t.model = p_model)
  ), top as (
    select max(score) as score from scored
  )
  select s.item_id, s.score::real
  from scored s, top t
  where s.image_sim >= p_min and s.score >= t.score - greatest(coalesce(p_margin, 0.06), 0)
  order by s.score desc
  limit greatest(1, least(coalesce(p_limit, 48), 100));
$$;

revoke all on function public.search_items_by_image(extensions.vector, int, real, real, real, text) from public;
grant execute on function public.search_items_by_image(extensions.vector, int, real, real, real, text) to anon, authenticated, service_role;
