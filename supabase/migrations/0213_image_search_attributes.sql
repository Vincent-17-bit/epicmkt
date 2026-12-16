create table if not exists public.item_image_attributes (
  item_id uuid primary key references public.items(id) on delete cascade,
  model text not null,
  colors text[] not null default '{}',
  tags text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.image_tag_vocab (
  tag text not null,
  model text not null,
  embedding extensions.vector(512) not null,
  primary key (tag, model)
);

alter table public.item_image_attributes enable row level security;
alter table public.image_tag_vocab enable row level security;
revoke all on public.item_image_attributes from public, anon, authenticated;
revoke all on public.image_tag_vocab from public, anon, authenticated;

create or replace function public.items_missing_attributes(p_model text, p_limit int default 200)
returns table (item_id uuid, image_path text)
language sql
stable
security definer
set search_path = public
as $$
  select i.id, first_photo.path
  from public.items i
  join lateral (
    select m.path
    from public.item_media m
    where m.item_id = i.id and m.kind = 'image'
    order by m.sort, m.created_at, m.id
    limit 1
  ) first_photo on true
  where i.visible and not i.draft
    and exists (select 1 from public.item_image_embeddings e where e.item_id = i.id and e.model = p_model)
    and not exists (select 1 from public.item_image_attributes a where a.item_id = i.id and a.model = p_model)
  limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

create or replace function public.save_image_attributes(p_item_id uuid, p_model text, p_colors text[], p_tag_count int default 3)
returns text[]
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  centre extensions.vector(512);
  picked text[];
begin
  select avg(e.embedding) into centre
  from public.item_image_embeddings e
  where e.item_id = p_item_id and e.model = p_model and position('#aug:' in e.image_path) = 0;

  if centre is null then
    picked := '{}';
  else
    select coalesce(array_agg(t.tag order by t.dist), '{}') into picked
    from (
      select v.tag, v.embedding <=> centre as dist
      from public.image_tag_vocab v
      where v.model = p_model
      order by v.embedding <=> centre
      limit greatest(1, least(coalesce(p_tag_count, 3), 5))
    ) t;
  end if;

  insert into public.item_image_attributes (item_id, model, colors, tags, updated_at)
  values (p_item_id, p_model, coalesce(p_colors, '{}'), picked, now())
  on conflict (item_id) do update
    set model = excluded.model, colors = excluded.colors, tags = excluded.tags, updated_at = now();
  return picked;
end;
$$;

create or replace function public.image_search_hints(p_embedding extensions.vector(512), p_ids uuid[], p_tag_count int default 3)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'queryTags',
    coalesce((
      select jsonb_agg(t.tag order by t.dist)
      from (
        select v.tag, v.embedding <=> p_embedding as dist
        from public.image_tag_vocab v
        order by v.embedding <=> p_embedding
        limit greatest(1, least(coalesce(p_tag_count, 3), 5))
      ) t
    ), '[]'::jsonb),
    'items',
    coalesce((
      select jsonb_agg(jsonb_build_object('id', a.item_id, 'colors', a.colors, 'tags', a.tags))
      from public.item_image_attributes a
      join public.public_items pi on pi.id = a.item_id
      where a.item_id = any (p_ids[1:200])
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.items_missing_attributes(text, int) from public, anon, authenticated;
revoke all on function public.save_image_attributes(uuid, text, text[], int) from public, anon, authenticated;
revoke all on function public.image_search_hints(extensions.vector, uuid[], int) from public;
grant execute on function public.items_missing_attributes(text, int) to service_role;
grant execute on function public.save_image_attributes(uuid, text, text[], int) to service_role;
grant execute on function public.image_search_hints(extensions.vector, uuid[], int) to anon, authenticated, service_role;
