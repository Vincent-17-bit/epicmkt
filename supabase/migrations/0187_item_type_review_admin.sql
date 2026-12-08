-- 0187: admin side of the "needs a product type" queue (item_type_review, filled by scripts/product-type-backfill.mjs, see 0186).
--   admin_item_type_review_list(status)         the queue with the shop and the candidate types the backfill found
--   admin_resolve_item_type_review(item, type)  sets the type on the item (it stays live) and closes the entry
--   admin_dismiss_item_type_review(item, note)  closes the entry and leaves the item as it is (the seller will fix it)
-- Additive and re-runnable: only creates or replaces functions.

create or replace function public.admin_item_type_review_list(p_status text default 'pending') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'resolved', 'dismissed', 'all') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at, x."itemId")
      from (select r.item_id as "itemId", r.item_name as "itemName", r.reason, r.candidates, r.status, r.created_at, r.resolved_at,
                   i.product_type_id as "typeId", b.id as "businessId", b.name as "businessName", b.category_id as "categoryId"
              from public.item_type_review r
              join public.businesses b on b.id = r.business_id
              join public.items i on i.id = r.item_id
             where coalesce(p_status, 'pending') = 'all' or r.status = coalesce(p_status, 'pending')
             limit 500) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_item_type_review_list(text) from public, anon;
grant execute on function public.admin_item_type_review_list(text) to authenticated, service_role;

create or replace function public.admin_resolve_item_type_review(p_item_id uuid, p_type_id text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row public.item_type_review;
begin
  if not public.has_role(array['owner', 'reviewer']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_type_id is null or not exists (select 1 from public.product_types t where t.id = p_type_id and t.active) then
    raise exception 'unknown_product_type' using errcode = 'P0001';
  end if;
  select * into v_row from public.item_type_review where item_id = p_item_id for update;
  if not found then raise exception 'review_not_found' using errcode = 'P0001'; end if;
  if v_row.status <> 'pending' then raise exception 'review_closed' using errcode = 'P0001'; end if;
  update public.items set product_type_id = p_type_id where id = p_item_id;
  update public.item_type_review set status = 'resolved', resolved_at = now() where item_id = p_item_id;
  perform public.admin_audit_action('item_type_review.resolved', 'item', p_item_id::text, jsonb_build_object('status', v_row.status, 'reason', v_row.reason),
    jsonb_build_object('status', 'resolved', 'typeId', p_type_id), null, v_row.business_id);
end $$;
revoke all on function public.admin_resolve_item_type_review(uuid, text) from public, anon;
grant execute on function public.admin_resolve_item_type_review(uuid, text) to authenticated, service_role;

create or replace function public.admin_dismiss_item_type_review(p_item_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row public.item_type_review;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.has_role(array['owner', 'reviewer']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(coalesce(v_note, '')) > 500 then raise exception 'invalid_note' using errcode = 'P0001'; end if;
  select * into v_row from public.item_type_review where item_id = p_item_id for update;
  if not found then raise exception 'review_not_found' using errcode = 'P0001'; end if;
  if v_row.status <> 'pending' then raise exception 'review_closed' using errcode = 'P0001'; end if;
  update public.item_type_review set status = 'dismissed', resolved_at = now() where item_id = p_item_id;
  perform public.admin_audit_action('item_type_review.dismissed', 'item', p_item_id::text, jsonb_build_object('status', v_row.status, 'reason', v_row.reason),
    jsonb_build_object('status', 'dismissed'), v_note, v_row.business_id);
end $$;
revoke all on function public.admin_dismiss_item_type_review(uuid, text) from public, anon;
grant execute on function public.admin_dismiss_item_type_review(uuid, text) to authenticated, service_role;
