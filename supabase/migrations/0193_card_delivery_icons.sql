-- Delivery icons on product cards (truck: local dispatch, plane: overseas, pin: pickup).
--
-- The cards are read from products_snapshot (the home grid) and products_by_ids (search), which carried the store's name, town and
-- hours but not how the store delivers. So a card could not say "pickup only" or "ships overseas" without guessing. Now:
--   stores   gain `delivery`   the public object of business_delivery(b): { offers, fee, ..., overseas: { ships, countries } }
--   items    gain `delivery_override` (the item's own mode: custom = delivered, none = pickup only), `local_only`, `blocked_countries`
-- All of it is already public (public_businesses.delivery, public_items.delivery / local_only / blocked_countries), so nothing new is
-- exposed. Keys are only added; every existing reader of the two functions is unaffected. Re-running is a no-op.
-- Rollback: re-run the products_snapshot and products_by_ids definitions of 0128 (and the 0121 / 0110 patches for the snapshot).

do $$
declare
  v_name text;
  v_def text;
  v_new text;
begin
  foreach v_name in array array['products_snapshot', 'products_by_ids'] loop
    select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = v_name;
    v_def := replace(v_def, E'\r', '');
    if position('delivery_override' in v_def) = 0 then
      -- the capped item list: the public_items columns the function reads
      v_new := regexp_replace(v_def, 'i\.has_options, i\.option_count, i\.department_id', 'i.has_options, i.option_count, i.delivery, i.local_only, i.blocked_countries, i.department_id');
      if v_new = v_def then raise exception '% : capped item column list not found', v_name; end if;
      v_def := v_new;
      -- the item list sent out
      v_new := regexp_replace(v_def, 'k\.has_options, k\.option_count, k\.department_id', 'k.has_options, k.option_count, k.delivery as delivery_override, k.local_only, k.blocked_countries, k.department_id');
      if v_new = v_def then raise exception '% : item column list not found', v_name; end if;
      v_def := v_new;
      -- the store list sent out (with or without the timezone column, which 0054 added)
      v_new := regexp_replace(v_def, '(select id, slug, name, plan_key, verification_level, category_id, town, county, hours, exceptions(, timezone)?)', '\1, delivery');
      if v_new = v_def then raise exception '% : store column list not found', v_name; end if;
      execute v_new;
    end if;
  end loop;
end $$;
