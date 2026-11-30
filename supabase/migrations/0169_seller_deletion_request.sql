-- 0169: seller account deletion is a request, not an instant delete.
--
-- Before: seller_request_deletion (0005) set status = 'deleted' at once and only notified admin.
-- Now:
--   * the seller asks (typing the business name, as before). The shop leaves every public page immediately: its status becomes
--     'deletion_requested', which no public view, search, trending, flash or sitemap path lists (they all require 'live'), and
--     none of the billing or lifecycle jobs touch it (they list the statuses they work on, and this is not one of them).
--   * the request is a row in change_requests (field 'deletion'), so admin decides it in the existing Approvals queue:
--     approve moves the shop to the recycle bin ('deleted', deleted_at set, the existing purge rules apply); decline needs a
--     reason and puts the shop back in the status it had. Either way the seller gets a message with the outcome.
--   * the seller can cancel while it is pending (seller_cancel_deletion).
--   * a request nobody answers is approved after 14 days (deletion_requests_expire, run daily by pg_cron), so none sits open forever.
-- Re-runnable.

alter table public.businesses add column if not exists deletion_prev_status text;

do $$
declare v_name text;
begin
  for v_name in select c.conname from pg_constraint c where c.conrelid = 'public.businesses'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%''suspended''%' and pg_get_constraintdef(c.oid) like '%status%' loop
    execute format('alter table public.businesses drop constraint %I', v_name);
  end loop;
  alter table public.businesses add constraint businesses_status_check
    check (status in ('pending','live','paused','suspended','expired','deleted','deletion_requested'));

  for v_name in select c.conname from pg_constraint c where c.conrelid = 'public.change_requests'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%''licence''%' loop
    execute format('alter table public.change_requests drop constraint %I', v_name);
  end loop;
  alter table public.change_requests add constraint change_requests_field_check
    check (field in ('name','category_id','phone','town','pin','licence','deletion'));
end $$;

-- The seller asks. Same name check as before; the shop is hidden at once; nothing is deleted yet.
create or replace function public.seller_request_deletion(p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := public.my_business_id();
  v_name text;
  v_status text;
begin
  if v_id is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  perform public.assert_seller_active();
  select b.name, b.status into v_name, v_status from public.businesses b where b.id = v_id for update;
  if v_status = 'deleted' then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if v_status = 'deletion_requested' then raise exception 'already_requested'; end if;
  if lower(btrim(coalesce(p_name, ''))) <> lower(btrim(v_name)) then raise exception 'name_mismatch'; end if;
  update public.change_requests c set status = 'cancelled', decided_at = now() where c.business_id = v_id and c.status = 'pending';
  insert into public.change_requests (business_id, field, old_value, new_value) values (v_id, 'deletion', v_status, 'deleted');
  update public.businesses b set status = 'deletion_requested', deletion_prev_status = v_status where b.id = v_id;
  perform public.write_audit(v_id, 'deletion_requested', 'business', v_id::text, jsonb_build_object('previous_status', v_status));
  perform public.notify_admin('deletion_requested', v_id, '{}');
end $$;

-- The seller changes their mind while it is pending.
create or replace function public.seller_cancel_deletion() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := public.my_business_id();
  v_prev text;
  v_status text;
begin
  if v_id is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  select b.status, b.deletion_prev_status into v_status, v_prev from public.businesses b where b.id = v_id for update;
  if v_status <> 'deletion_requested' then raise exception 'nothing_to_cancel'; end if;
  update public.change_requests c set status = 'cancelled', decided_at = now() where c.business_id = v_id and c.field = 'deletion' and c.status = 'pending';
  update public.businesses b set status = coalesce(v_prev, 'paused'), deletion_prev_status = null where b.id = v_id;
  perform public.write_audit(v_id, 'deletion_cancelled', 'business', v_id::text, jsonb_build_object('restored_status', coalesce(v_prev, 'paused')));
end $$;

-- Settles one deletion request. Shared by the admin decision and the 14 day expiry.
create or replace function public.deletion_request_settle(p_request uuid, p_approve boolean, p_note text, p_actor uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.change_requests;
  v_prev text;
begin
  select * into c from public.change_requests where id = p_request and field = 'deletion' for update;
  if not found then raise exception 'not_found'; end if;
  if c.status <> 'pending' then raise exception 'already_decided'; end if;
  select b.deletion_prev_status into v_prev from public.businesses b where b.id = c.business_id for update;

  if p_approve then
    update public.businesses b set status = 'deleted', deleted_at = now(), deletion_prev_status = null where b.id = c.business_id;
  else
    update public.businesses b set status = coalesce(v_prev, nullif(c.old_value, ''), 'paused'), deletion_prev_status = null where b.id = c.business_id and b.status = 'deletion_requested';
  end if;
  update public.change_requests set status = case when p_approve then 'approved' else 'rejected' end, admin_note = p_note, decided_by = p_actor, decided_at = now() where id = p_request;

  insert into public.audit_log (business_id, actor_id, actor_role, action, entity, entity_id, data)
  values (c.business_id, p_actor, p_role, case when p_approve then 'deletion_approved' else 'deletion_declined' end, 'change_request', p_request::text,
          jsonb_build_object('reason', p_note, 'auto', p_role = 'system'));

  perform public.post_seller_message(c.business_id, 'change',
    case when p_approve then 'Your account deletion was approved' else 'Your account was not deleted' end,
    case when p_approve then 'Your listing has been removed. If this was a mistake, contact support soon: deleted accounts are kept briefly before they are erased.'
         else 'We did not delete your account. ' || coalesce(p_note, '') || ' Your listing is back as it was.' end,
    jsonb_build_object('change_request_id', p_request, 'field', 'deletion'), 'change:' || p_request::text);
end $$;
revoke all on function public.deletion_request_settle(uuid, boolean, text, uuid, text) from public, anon, authenticated;
grant execute on function public.deletion_request_settle(uuid, boolean, text, uuid, text) to service_role;

-- Admin decisions on a deletion go through the same RPC as every other change request (same roles, same reason rule). The old
-- function is wrapped, not copied: any other field is handled exactly as before.
do $$
begin
  if to_regprocedure('public.admin_decide_change_request_pre_deletion(uuid,boolean,text)') is null then
    alter function public.admin_decide_change_request(uuid, boolean, text) rename to admin_decide_change_request_pre_deletion;
  end if;
end $$;
revoke all on function public.admin_decide_change_request_pre_deletion(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_decide_change_request_pre_deletion(uuid, boolean, text) to service_role;

create or replace function public.admin_decide_change_request(p_id uuid, p_approve boolean, p_note text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_field text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.has_role(array['owner', 'reviewer']) then raise exception 'forbidden' using errcode = '42501'; end if;
  select c.field into v_field from public.change_requests c where c.id = p_id;
  if v_field is distinct from 'deletion' then
    return public.admin_decide_change_request_pre_deletion(p_id, p_approve, p_note);
  end if;
  if not coalesce(p_approve, false) and (v_note is null or char_length(v_note) < 5) then raise exception 'reason_required'; end if;
  perform public.deletion_request_settle(p_id, coalesce(p_approve, false), v_note, auth.uid(), 'admin');
  return true;
end $$;
revoke all on function public.admin_decide_change_request(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide_change_request(uuid, boolean, text) to authenticated, service_role;

-- Nobody answered: approve after p_days (default 14). Returns how many were settled.
create or replace function public.deletion_requests_expire(p_days integer default 14) returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_n integer := 0;
begin
  for r in select c.id from public.change_requests c where c.field = 'deletion' and c.status = 'pending'
            and c.created_at < now() - make_interval(days => greatest(coalesce(p_days, 14), 1)) order by c.created_at loop
    perform public.deletion_request_settle(r.id, true, 'No answer within ' || greatest(coalesce(p_days, 14), 1) || ' days', null, 'system');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function public.deletion_requests_expire(integer) from public, anon, authenticated;
grant execute on function public.deletion_requests_expire(integer) to service_role;

revoke all on function public.seller_request_deletion(text), public.seller_cancel_deletion() from public, anon;
grant execute on function public.seller_request_deletion(text), public.seller_cancel_deletion() to authenticated, service_role;

-- The new job is watched in Admin > Automation like the others (scripts/cron-schedule.test.mjs requires every scheduled job here).
create or replace function public.admin_job_names() returns text[]
language sql immutable as $$ select array['dispatch-messages', 'daily-lifecycle', 'proofs-purge', 'media-gc', 'search-rollups', 'pay-reconcile', 'trending', 'deletion-expiry'] $$;
