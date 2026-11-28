-- 0167: admin flags list returns each flag's proof attachments.
-- Sellers attach proofs to a flag (seller-proof-upload-url / seller-proof-finalize). The admin list now carries their metadata
-- (id, original_name, mime, size_bytes, status) so the page can offer an "Open" button per file, which asks admin-proof-url for a
-- fresh 60 second signed URL (audited, rate limited). Paths are never returned. Same role check as before. Re-runnable.

create or replace function public.admin_flags_query(
  p_status text default 'open', p_search text default null, p_limit integer default 50, p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_total bigint;
  v_rows jsonb;
begin
  if not public.has_role(array['owner', 'reviewer', 'support']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('all', 'open', 'replied', 'resolved') then raise exception 'invalid_status'; end if;

  select count(*) into v_total
    from public.flags f join public.businesses b on b.id = f.business_id
   where (coalesce(p_status, 'all') = 'all' or f.status = p_status)
     and (v_search is null or b.name ilike '%' || v_search || '%' or f.reason ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) into v_rows from (
    select f.id, f.business_id, b.name as business_name, f.item_id, i.name as item_name, f.reason, f.status,
           f.seller_message, f.seller_reply, f.replied_at, f.due_at, f.created_at, f.resolved_at,
           (f.status <> 'resolved' and f.due_at is not null and f.due_at < now()) as overdue,
           -- Proofs the seller attached. Only metadata: a file is opened through the admin-proof-url function (short signed URL, audited).
           coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'original_name', a.original_name, 'mime', a.mime,
                                                         'size_bytes', a.size_bytes, 'status', a.status) order by a.created_at, a.id)
                       from public.flag_attachments a where a.flag_id = f.id), '[]'::jsonb) as attachments
      from public.flags f
      join public.businesses b on b.id = f.business_id
      left join public.items i on i.id = f.item_id
     where (coalesce(p_status, 'all') = 'all' or f.status = p_status)
       and (v_search is null or b.name ilike '%' || v_search || '%' or f.reason ilike '%' || v_search || '%')
     order by f.created_at desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)
  ) x;
  return jsonb_build_object('rows', v_rows, 'total', v_total);
end $$;

revoke all on function public.admin_flags_query(text, text, integer, integer) from public, anon;
grant execute on function public.admin_flags_query(text, text, integer, integer) to authenticated, service_role;
