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
    select r.path
    from (
      select m2.path,
        row_number() over (order by m2.sort, m2.created_at, m2.id) as pos,
        exists (select 1 from public.item_variants v where v.item_id = m2.item_id and m2.id = any (v.media_ids)) as variant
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
    )
  limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

revoke all on function public.items_missing_embeddings(text, int) from public, anon, authenticated;
grant execute on function public.items_missing_embeddings(text, int) to service_role;
