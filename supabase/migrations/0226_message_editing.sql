-- 0226_message_editing.sql
-- A typing mistake in an in-app message can be corrected for 5 minutes after sending. The same message is updated in place (no new message,
-- no new notification) and both sides see that it was edited. Only the person who wrote it can edit it.
--
--   messages.edited_at                      when the text was last corrected (null = never).
--   admin_edit_message(message, body)       staff correct their own message.
--   seller_edit_message(message, body)      a seller corrects their own reply.

alter table public.messages add column if not exists edited_at timestamptz;

create or replace function public.admin_edit_message(p_id uuid, p_body text) returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  r public.messages;
begin
  if not public.has_role(array['reviewer', 'support']) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into r from public.messages m where m.id = p_id and m.channel = 'in_app' and m.sender = 'admin' for update;
  if not found then raise exception 'message_not_found' using errcode = 'P0001'; end if;
  if r.created_by is distinct from auth.uid() then raise exception 'not_your_message' using errcode = 'P0001'; end if;
  if r.created_at < now() - interval '5 minutes' then raise exception 'edit_window_closed' using errcode = 'P0001'; end if;
  if v_body = '' then raise exception 'body_required' using errcode = 'P0001'; end if;
  if char_length(v_body) > 4000 then raise exception 'body_too_long' using errcode = 'P0001'; end if;
  if v_body = r.body then return r; end if;
  perform public.admin_audit_action('message.edit', 'business', r.business_id::text,
    jsonb_build_object('message_id', r.id, 'body', r.body), jsonb_build_object('message_id', r.id, 'body', v_body), 'Message corrected', r.business_id);
  update public.messages set body = v_body, edited_at = now() where id = p_id returning * into r;
  return r;
end $$;
revoke all on function public.admin_edit_message(uuid, text) from public, anon;
grant execute on function public.admin_edit_message(uuid, text) to authenticated, service_role;

create or replace function public.seller_edit_message(p_id uuid, p_body text) returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := public.my_business_id();
  v_body text := btrim(coalesce(p_body, ''));
  r public.messages;
begin
  if v_id is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  perform public.assert_seller_active();
  select * into r from public.messages m where m.id = p_id and m.business_id = v_id and m.channel = 'in_app' and m.sender = 'seller' for update;
  if not found then raise exception 'message_not_found' using errcode = 'P0001'; end if;
  if r.created_by is distinct from auth.uid() then raise exception 'not_your_message' using errcode = 'P0001'; end if;
  if r.created_at < now() - interval '5 minutes' then raise exception 'edit_window_closed' using errcode = 'P0001'; end if;
  if v_body = '' then raise exception 'reply_too_short' using errcode = 'P0001'; end if;
  if char_length(v_body) > 2000 then raise exception 'reply_too_long' using errcode = 'P0001'; end if;
  if v_body = r.body then return r; end if;
  update public.messages set body = v_body, edited_at = now() where id = p_id returning * into r;
  return r;
end $$;
revoke all on function public.seller_edit_message(uuid, text) from public, anon;
grant execute on function public.seller_edit_message(uuid, text) to authenticated, service_role;
