-- 0174: seller_bulk_items('show') can publish what it can and report the rest.
--
-- Until now one publish-blocked item (items_spec_gate raises publish_blocked) undid the whole call. With args.skipBlocked = true
-- (the multi-select "Show" in the catalogue) each item is tried on its own: the ones that pass go live, the blocked ones stay as they
-- are, and the answer lists them:
--   { affected, skipped, blocked: [{ id, blockers: [{ key, label, message, ... }] }] }   -- `skipped` counts the blocked ones too
-- Without skipBlocked nothing changes: the call is all-or-nothing and raises publish_blocked, which is what the item editor and the
-- single-item Show/Hide rely on. Only publish_blocked is caught; any other error still aborts the whole call.

create or replace function public.seller_bulk_items(p_action text, p_ids uuid[], p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := public.my_business_id();
  v_ids uuid[];
  v_n integer := 0;
  v_skipped integer := 0;
  v_tenths integer;
  v_section text;
  v_avail text;
  v_blocked integer := 0;
  v_one uuid;
  v_row integer;
  v_msg text;
  v_detail text;
  v_publish_blocked jsonb := '[]'::jsonb;
  v_skip_blocked boolean := coalesce(p_args ->> 'skipBlocked', '') = 'true';
begin
  perform public.assert_seller_active();
  if v_id is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('hide','show','delete','move_section','set_availability','price_percent','confirm_prices') then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 then raise exception 'no_items' using errcode = 'P0001'; end if;
  if cardinality(p_ids) > 500 then raise exception 'too_many_items' using errcode = 'P0001'; end if;

  perform 1 from public.items i where i.business_id = v_id and i.id = any (p_ids) and not i.removed_by_admin order by i.id for update;
  select coalesce(array_agg(i.id order by i.id), '{}') into v_ids
    from public.items i
    where i.business_id = v_id and i.id = any (p_ids) and not i.removed_by_admin;
  v_skipped := cardinality(p_ids) - cardinality(v_ids);

  if p_action = 'hide' then
    update public.items set visible = false where id = any (v_ids) and visible;
    get diagnostics v_n = row_count;
  elsif p_action = 'show' then
    if v_skip_blocked then
      -- 0173: publish what can be published and report the rest. Each item is its own sub-transaction, so one that items_spec_gate
      -- refuses (publish_blocked) does not undo the others. Only that refusal is caught; any other error still aborts the call.
      foreach v_one in array v_ids loop
        begin
          update public.items set visible = true, draft = false where id = v_one and (not visible or draft);
          get diagnostics v_row = row_count;
          v_n := v_n + v_row;
        exception when raise_exception then
          get stacked diagnostics v_msg = message_text, v_detail = pg_exception_detail;
          if v_msg is distinct from 'publish_blocked' then raise; end if;
          v_publish_blocked := v_publish_blocked || jsonb_build_array(jsonb_build_object('id', v_one, 'blockers', coalesce(nullif(v_detail, '')::jsonb, '[]'::jsonb)));
        end;
      end loop;
      v_skipped := v_skipped + jsonb_array_length(v_publish_blocked);
    else
      update public.items set visible = true, draft = false where id = any (v_ids) and (not visible or draft);
      get diagnostics v_n = row_count;
    end if;
  elsif p_action = 'delete' then
    delete from public.items where id = any (v_ids);
    get diagnostics v_n = row_count;
  elsif p_action = 'move_section' then
    v_section := nullif(btrim(coalesce(p_args ->> 'section', '')), '');
    if v_section is not null and char_length(v_section) > 60 then raise exception 'invalid_section' using errcode = 'P0001'; end if;
    update public.items set section = v_section where id = any (v_ids) and section is distinct from v_section;
    get diagnostics v_n = row_count;
  elsif p_action = 'set_availability' then
    v_avail := p_args ->> 'availability';
    if v_avail is null or v_avail not in ('available','limited_stock','out_of_stock','unavailable','by_appointment') then
      raise exception 'invalid_availability' using errcode = 'P0001';
    end if;
    -- A counted item takes its availability from its count, so a status alone cannot relist it: with no stock in hand it
    -- would flip straight back out. Those are skipped, and the seller is told to give them a count (Back in stock).
    select count(*) into v_blocked from public.items i
      where i.id = any (v_ids) and i.track_stock and v_avail in ('available','limited_stock') and coalesce(i.stock_count, 0) <= 0;
    update public.items set
      availability = v_avail,
      stock_count = case when track_stock and v_avail in ('out_of_stock','unavailable') then 0 else stock_count end
    where id = any (v_ids) and availability <> v_avail
      and not (track_stock and v_avail in ('available','limited_stock') and coalesce(stock_count, 0) <= 0);
    get diagnostics v_n = row_count;
    v_skipped := v_skipped + v_blocked;
  elsif p_action = 'price_percent' then
    begin
      v_tenths := round((p_args ->> 'percent')::numeric * 10)::integer;
    exception when others then
      raise exception 'invalid_percent' using errcode = 'P0001';
    end;
    if v_tenths = 0 or v_tenths < -900 or v_tenths > 3000 then raise exception 'invalid_percent' using errcode = 'P0001'; end if;
    if exists (
      select 1 from public.items i
      where i.id = any (v_ids) and i.price_type in ('fixed','from','range') and not exists (select 1 from public.flash_sales s where s.item_id = i.id and s.status in ('scheduled','live'))
        and greatest(public.seller_scale_price(i.price, v_tenths), coalesce(public.seller_scale_price(i.price_max, v_tenths), 0)) > 9999999999.99
    ) then raise exception 'price_too_large' using errcode = 'P0001'; end if;
    -- 0086: variant prices follow the item's percent change, for the same items.
    if exists (
      select 1 from public.item_variants x join public.items i on i.id = x.item_id
      where i.id = any (v_ids) and i.price_type in ('fixed','from','range') and x.price is not null and not exists (select 1 from public.flash_sales s where s.item_id = i.id and s.status in ('scheduled','live'))
        and public.seller_scale_price(x.price, v_tenths) > 9999999999.99
    ) then raise exception 'price_too_large' using errcode = 'P0001'; end if;
    update public.items i set
      price = public.seller_scale_price(i.price, v_tenths),
      price_max = public.seller_scale_price(i.price_max, v_tenths),
      sale_price = case
        when i.sale_price is null then null
        when public.seller_scale_price(i.sale_price, v_tenths) < public.seller_scale_price(i.price, v_tenths) then public.seller_scale_price(i.sale_price, v_tenths)
        when public.seller_scale_price(i.price, v_tenths) > 1 then public.seller_scale_price(i.price, v_tenths) - 1
        else null end
    where i.id = any (v_ids) and i.price_type in ('fixed','from','range') and i.price is not null
      and not exists (select 1 from public.flash_sales s where s.item_id = i.id and s.status in ('scheduled','live'));
    get diagnostics v_n = row_count;
    v_skipped := v_skipped + (cardinality(v_ids) - v_n);
    update public.item_variants x set
      price = public.seller_scale_price(x.price, v_tenths),
      sale_price = case
        when x.sale_price is null then null
        when public.seller_scale_price(x.sale_price, v_tenths) < public.seller_scale_price(x.price, v_tenths) then public.seller_scale_price(x.sale_price, v_tenths)
        when public.seller_scale_price(x.price, v_tenths) > 1 then public.seller_scale_price(x.price, v_tenths) - 1
        else null end,
      updated_at = now()
    where x.item_id = any (v_ids) and x.price is not null
      and exists (select 1 from public.items i where i.id = x.item_id and i.price_type in ('fixed','from','range')
                  and not exists (select 1 from public.flash_sales s where s.item_id = i.id and s.status in ('scheduled','live')));   -- 0086
  else
    update public.items set price_confirmed_at = now() where id = any (v_ids);
    get diagnostics v_n = row_count;
  end if;

  perform public.write_audit(v_id, 'items_bulk_' || p_action, 'item', null, jsonb_build_object('count', v_n, 'skipped', v_skipped, 'args', coalesce(p_args, '{}'))
    || case when jsonb_array_length(v_publish_blocked) > 0 then jsonb_build_object('blocked', (select jsonb_agg(x ->> 'id') from jsonb_array_elements(v_publish_blocked) x)) else '{}'::jsonb end);
  -- `blocked` is only present when the caller asked to skip blocked items (args.skipBlocked): [{ id, blockers: [{ key, label, message, ... }] }].
  return jsonb_build_object('affected', v_n, 'skipped', v_skipped)
    || case when p_action = 'show' and v_skip_blocked then jsonb_build_object('blocked', v_publish_blocked) else '{}'::jsonb end;
end $$;

revoke all on function public.seller_bulk_items(text, uuid[], jsonb) from public, anon;
grant execute on function public.seller_bulk_items(text, uuid[], jsonb) to authenticated, service_role;
