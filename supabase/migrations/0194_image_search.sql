create extension if not exists vector with schema extensions;

create table if not exists public.item_image_embeddings (
  item_id uuid not null references public.items(id) on delete cascade,
  image_path text not null,
  model text not null,
  embedding extensions.vector(512) not null,
  created_at timestamptz not null default now(),
  primary key (item_id, image_path)
);

alter table public.item_image_embeddings enable row level security;
revoke all on public.item_image_embeddings from public, anon, authenticated;
grant all on public.item_image_embeddings to service_role;

create index if not exists item_image_embeddings_hnsw
  on public.item_image_embeddings using hnsw (embedding extensions.vector_cosine_ops);

create or replace function public.search_items_by_image(p_embedding extensions.vector(512), p_limit int default 48, p_min real default 0.2)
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
    select n.item_id, max(n.sim) as sim from near n group by n.item_id
  )
  select b.item_id, b.sim::real
  from best b
  join public.public_items pi on pi.id = b.item_id
  where b.sim >= p_min
  order by b.sim desc
  limit greatest(1, least(coalesce(p_limit, 48), 100));
$$;

revoke all on function public.search_items_by_image(extensions.vector, int, real) from public;
grant execute on function public.search_items_by_image(extensions.vector, int, real) to anon, authenticated, service_role;

create or replace function public.items_missing_embeddings(p_model text, p_limit int default 200)
returns table (item_id uuid, image_path text)
language sql
stable
security definer
set search_path = public
as $$
  select i.id, m.path
  from public.items i
  join lateral (
    select m2.path from public.item_media m2
    where m2.item_id = i.id and m2.kind = 'image'
    order by m2.sort, m2.created_at, m2.id
    limit 4
  ) m on true
  where i.visible and not i.draft
    and not exists (
      select 1 from public.item_image_embeddings e
      where e.item_id = i.id and e.image_path = m.path and e.model = p_model
    )
  limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

revoke all on function public.items_missing_embeddings(text, int) from public, anon, authenticated;
grant execute on function public.items_missing_embeddings(text, int) to service_role;
