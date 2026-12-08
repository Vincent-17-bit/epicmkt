-- 0185: seller_item_season refuses a suspended seller, like every other seller function.
--
-- 0182 added seller_item_season without assert_seller_active(), so a seller whose account is suspended could still read an item's season tag.
-- The rule "every plpgsql seller_* function calls assert_seller_active(), except notices, replies, payments and login codes" is enforced by
-- supabase/tests/conversations.test.mjs. The body is 0182's, with that one call added first. Grants are unchanged (create or replace keeps them).

create or replace function public.seller_item_season(p_item uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_biz uuid := public.my_business_id(); v_season jsonb := public.season_open(); r record;
begin
  perform public.assert_seller_active();
  if v_biz is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if not exists (select 1 from public.items where id = p_item and business_id = v_biz) then raise exception 'item_not_found' using errcode = 'P0001'; end if;
  if v_season is null then return jsonb_build_object('season', null, 'tagged', false); end if;
  select gift_title, gift_note, starts_on, ends_on into r from public.season_items where season_id = v_season ->> 'id' and item_id = p_item;
  return jsonb_build_object('season', v_season, 'tagged', found, 'giftTitle', r.gift_title, 'giftNote', r.gift_note, 'from', r.starts_on, 'until', r.ends_on);
end $$;
