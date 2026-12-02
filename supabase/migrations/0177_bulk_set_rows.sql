-- 0177: seller_bulk_items('set_rows'): edit the price and the in or out of stock flag of several items in one call, for the catalogue price table.
--
-- args.rows = [{ id, price?, availability?, salePrice?, stockCount? }], at most 500, each tried on its own: a row that cannot be saved is
-- reported and the others still save (a row is all or nothing). Price: fixed or from-price items only, never one with options, quantity
-- prices or a flash sale, between 0.01 and 9999999999.99; a sale price that would no longer be below the new price is cleared.
-- Availability: any of the five values (the table sends available or out_of_stock, undo sends back what the row had); a counted item cannot be set back to available without a count (needs_count). History and
-- price confirmation are written by the existing item triggers. salePrice and stockCount are for undo: they put back what a row had.
-- Answer: { affected, skipped, failed: [{ id, reason }], applied: [{ id, before: { price, salePrice, availability, stockCount } }] }.
-- Every other action is unchanged from 0174.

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
  v_r jsonb;
  v_it public.items;
  v_failed jsonb := '[]'::jsonb;
  v_applied jsonb := '[]'::jsonb;
  v_new_price numeric;
  v_new_sale numeric;
  v_new_avail text;
  v_new_count integer;
begin
  perform public.assert_seller_active();
  if v_id is null then raise exception 'not_a_seller' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('hide','show','delete','move_section','set_availability','price_percent','confirm_prices','set_rows') then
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
  elsif p_action = 'set_rows' then
    if jsonb_typeof(p_args -> 'rows') is distinct from 'array' or jsonb_array_length(p_args -> 'rows') = 0 or jsonb_array_length(p_args -> 'rows') > 500 then
      raise exception 'invalid_rows' using errcode = 'P0001';
    end if;
    for v_r in select value from jsonb_array_elements(p_args -> 'rows') loop
      begin
        select * into v_it from public.items i where i.id = (v_r ->> 'id')::uuid and i.id = any (v_ids);
        if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
        v_new_price := v_it.price;
        v_new_sale := v_it.sale_price;
        v_new_avail := v_it.availability;
        v_new_count := v_it.stock_count;
        if v_r ? 'price' then
          if v_it.price_type not in ('fixed','from') or v_it.price is null then raise exception 'no_fixed_price' using errcode = 'P0001'; end if;
          if v_it.has_options then raise exception 'has_options' using errcode = 'P0001'; end if;
          if v_it.price_tiers is not null then raise exception 'has_tiers' using errcode = 'P0001'; end if;
          if exists (select 1 from public.flash_sales s where s.item_id = v_it.id and s.status in ('scheduled','live')) then raise exception 'in_flash_sale' using errcode = 'P0001'; end if;
          begin
            v_new_price := round((v_r ->> 'price')::numeric, 2);
          exception when others then
            raise exception 'invalid_price' using errcode = 'P0001';
          end;
          if v_new_price is null or v_new_price < 0.01 or v_new_price > 9999999999.99 then raise exception 'invalid_price' using errcode = 'P0001'; end if;
          if v_r ? 'salePrice' then
            v_new_sale := nullif(v_r ->> 'salePrice', '')::numeric;
          elsif v_new_sale is not null and v_new_sale >= v_new_price then
            v_new_sale := null;
          end if;
        end if;
        if v_r ? 'availability' then
          v_new_avail := v_r ->> 'availability';
          if v_new_avail not in ('available','limited_stock','out_of_stock','unavailable','by_appointment') then raise exception 'invalid_availability' using errcode = 'P0001'; end if;
          if v_it.has_options then raise exception 'has_options' using errcode = 'P0001'; end if;
          if v_it.track_stock then
            if v_r ? 'stockCount' then
              v_new_count := (v_r ->> 'stockCount')::integer;
            elsif v_new_avail in ('out_of_stock','unavailable') then
              v_new_count := 0;
            end if;
            if v_new_avail in ('available','limited_stock') and coalesce(v_new_count, 0) <= 0 then raise exception 'needs_count' using errcode = 'P0001'; end if;
          end if;
        end if;
        update public.items set price = v_new_price, sale_price = v_new_sale, availability = v_new_avail, stock_count = v_new_count where id = v_it.id;
        v_applied := v_applied || jsonb_build_array(jsonb_build_object('id', v_it.id, 'before', jsonb_build_object(
          'price', v_it.price, 'salePrice', v_it.sale_price, 'availability', v_it.availability, 'stockCount', v_it.stock_count)));
      exception when others then
        v_failed := v_failed || jsonb_build_array(jsonb_build_object('id', v_r ->> 'id', 'reason',
          case when sqlerrm ~ '^[a-z_]+$' then sqlerrm else 'could_not_save' end));
      end;
    end loop;
    v_n := jsonb_array_length(v_applied);
    v_skipped := v_skipped + jsonb_array_length(v_failed);
  else
    update public.items set price_confirmed_at = now() where id = any (v_ids);
    get diagnostics v_n = row_count;
  end if;

  perform public.write_audit(v_id, 'items_bulk_' || p_action, 'item', null, jsonb_build_object('count', v_n, 'skipped', v_skipped, 'args', case when p_action = 'set_rows' then jsonb_build_object('rows', jsonb_array_length(p_args -> 'rows')) else coalesce(p_args, '{}') end)
    || case when jsonb_array_length(v_publish_blocked) > 0 then jsonb_build_object('blocked', (select jsonb_agg(x ->> 'id') from jsonb_array_elements(v_publish_blocked) x)) else '{}'::jsonb end);
  -- `blocked` is only present when the caller asked to skip blocked items (args.skipBlocked): [{ id, blockers: [{ key, label, message, ... }] }].
  return jsonb_build_object('affected', v_n, 'skipped', v_skipped)
    || case when p_action = 'show' and v_skip_blocked then jsonb_build_object('blocked', v_publish_blocked) else '{}'::jsonb end
    || case when p_action = 'set_rows' then jsonb_build_object('failed', v_failed, 'applied', v_applied) else '{}'::jsonb end;
end $$;
