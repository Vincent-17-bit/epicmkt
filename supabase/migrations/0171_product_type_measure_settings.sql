-- 0171_product_type_measure_settings.sql
-- The admin type save now carries a type's unit, minimum, step and price rule (extras.measureUnit, measureMin, measureStep, priceRule).
-- Until now the save, the list and the published versions dropped extras, so those four could only be set by a migration.
-- Owner only, checked, audited and versioned like every other type field. Other extras (tiers, packs, open, ...) are never touched.

create or replace function public.product_type_body(t public.product_types) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('name', t.name, 'kind', t.kind, 'departmentId', t.department_id, 'categoryIds', to_jsonb(coalesce(t.category_ids, '{}')),
    'restrictedTo', to_jsonb(coalesce(t.restricted_to, '{}')), 'quantityMode', t.quantity_mode, 'sizeChartId', t.size_chart_id, 'axes', t.axes, 'active', t.active,
    'extras', coalesce(jsonb_strip_nulls(jsonb_build_object('measureUnit', t.extras -> 'measureUnit', 'measureMin', t.extras -> 'measureMin',
      'measureStep', t.extras -> 'measureStep', 'priceRule', t.extras -> 'priceRule')), '{}'::jsonb))
$$;

create or replace function public.admin_check_product_type(p_id text, p_type jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_cur jsonb;
  v_name text := btrim(coalesce(p_type ->> 'name', ''));
  v_dept text := nullif(p_type ->> 'departmentId', '');
  v_cats text[];
  v_restricted text[];
  v_axes jsonb := coalesce(p_type -> 'axes', '[]'::jsonb);
  v_kind text;
  v_mode text;
  v_chart uuid;
  v_in jsonb;
  v_ex jsonb := '{}'::jsonb;
  v_unit text;
  v_rule text;
  v_min numeric;
  v_step numeric;
begin
  if p_id is null or p_id !~ '^[a-z][a-z0-9-]{1,39}$' then raise exception 'invalid_type_id' using errcode = 'P0001'; end if;
  select public.product_type_body(t) into v_cur from public.product_types t where t.id = p_id;
  if v_name = '' or char_length(v_name) > 60 then raise exception 'invalid_type_name' using errcode = 'P0001'; end if;
  if v_dept is not null and not exists (select 1 from public.departments where id = v_dept) then raise exception 'invalid_department' using errcode = 'P0001'; end if;
  select coalesce(array_agg(distinct c order by c), '{}') into v_cats from jsonb_array_elements_text(coalesce(p_type -> 'categoryIds', '[]'::jsonb)) c;
  if exists (select 1 from unnest(v_cats) c where not exists (select 1 from public.categories k where k.id = c)) then raise exception 'invalid_categories' using errcode = 'P0001'; end if;
  if not public.product_type_axes_valid(v_axes) then raise exception 'invalid_axes' using errcode = 'P0001'; end if;

  v_kind := coalesce(nullif(p_type ->> 'kind', ''), v_cur ->> 'kind', 'good');
  if v_kind not in ('good', 'service', 'package') then raise exception 'invalid_kind' using errcode = 'P0001'; end if;
  v_mode := coalesce(nullif(p_type ->> 'quantityMode', ''), v_cur ->> 'quantityMode', 'units');
  if v_mode not in ('units', 'measure', 'none') then raise exception 'invalid_quantity_mode' using errcode = 'P0001'; end if;

  if p_type ? 'sizeChartId' then
    if jsonb_typeof(p_type -> 'sizeChartId') = 'null' or p_type ->> 'sizeChartId' = '' then v_chart := null;
    elsif p_type ->> 'sizeChartId' !~ '^[0-9a-f-]{36}$' or not exists (select 1 from public.size_charts where id = (p_type ->> 'sizeChartId')::uuid) then
      raise exception 'invalid_size_chart' using errcode = 'P0001';
    else v_chart := (p_type ->> 'sizeChartId')::uuid; end if;
  else
    v_chart := nullif(v_cur ->> 'sizeChartId', '')::uuid;
  end if;

  if p_type ? 'restrictedTo' then
    if jsonb_typeof(p_type -> 'restrictedTo') <> 'array' then raise exception 'invalid_restricted_to' using errcode = 'P0001'; end if;
    select coalesce(array_agg(distinct c order by c), '{}') into v_restricted from jsonb_array_elements_text(p_type -> 'restrictedTo') c;
    if exists (select 1 from unnest(v_restricted) c where c = '' or not exists (select 1 from public.categories k where k.id = c)) then
      raise exception 'invalid_restricted_to' using errcode = 'P0001';
    end if;
  else
    select coalesce(array_agg(c), '{}') into v_restricted from jsonb_array_elements_text(coalesce(v_cur -> 'restrictedTo', '[]'::jsonb)) c;
  end if;

  if p_type ? 'extras' then
    if jsonb_typeof(p_type -> 'extras') <> 'object' then raise exception 'invalid_extras' using errcode = 'P0001'; end if;
    v_in := p_type -> 'extras';
  else
    v_in := coalesce(v_cur -> 'extras', '{}'::jsonb);
  end if;
  v_rule := nullif(v_in ->> 'priceRule', '');
  if v_rule is not null then
    if v_rule <> all (array['per-duration', 'per-distance', 'per-visit', 'per-job', 'quantity-packs', 'tiers-by-pages', 'per-model', 'per-guest']) then
      raise exception 'invalid_price_rule' using errcode = 'P0001';
    end if;
    v_ex := v_ex || jsonb_build_object('priceRule', v_rule);
  end if;
  if v_mode = 'measure' and (v_in ? 'measureUnit' or v_in ? 'measureMin' or v_in ? 'measureStep') then
    v_unit := v_in ->> 'measureUnit';
    if v_unit is null or v_unit <> all (array['kg', 'L', 'm', 'km', 'tonne', 'night', 'month', 'session']) then raise exception 'invalid_measure_unit' using errcode = 'P0001'; end if;
    if jsonb_typeof(v_in -> 'measureMin') is distinct from 'number' or jsonb_typeof(v_in -> 'measureStep') is distinct from 'number' then
      raise exception 'invalid_measure_step' using errcode = 'P0001';
    end if;
    v_min := (v_in ->> 'measureMin')::numeric;
    v_step := (v_in ->> 'measureStep')::numeric;
    if v_min <= 0 or v_step <= 0 or v_min > 100000 or v_step > v_min or abs(round(v_min / v_step) - v_min / v_step) > 0.000001 then
      raise exception 'invalid_measure_step' using errcode = 'P0001';
    end if;
    v_ex := v_ex || jsonb_build_object('measureUnit', v_unit, 'measureMin', v_min, 'measureStep', v_step);
  end if;

  return jsonb_build_object('name', v_name, 'kind', v_kind, 'departmentId', v_dept, 'categoryIds', to_jsonb(v_cats), 'restrictedTo', to_jsonb(v_restricted),
    'quantityMode', v_mode, 'sizeChartId', v_chart, 'axes', v_axes, 'active', coalesce((p_type ->> 'active')::boolean, (v_cur ->> 'active')::boolean, true),
    'extras', v_ex);
end $$;

create or replace function public.apply_product_type(p_id text, p_body jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cats text[] := array(select jsonb_array_elements_text(p_body -> 'categoryIds'));
  v_restricted text[] := array(select jsonb_array_elements_text(p_body -> 'restrictedTo'));
  v_extras jsonb := coalesce(p_body -> 'extras', '{}'::jsonb);
begin
  insert into public.product_types (id, slug, name, kind, department_id, category_ids, restricted_to, quantity_mode, size_chart_id, axes, active, extras)
  values (p_id, p_id, p_body ->> 'name', p_body ->> 'kind', p_body ->> 'departmentId', v_cats, v_restricted, p_body ->> 'quantityMode',
    nullif(p_body ->> 'sizeChartId', '')::uuid, p_body -> 'axes', (p_body ->> 'active')::boolean, v_extras)
  on conflict (id) do update set name = excluded.name, kind = excluded.kind, department_id = excluded.department_id, category_ids = excluded.category_ids,
    restricted_to = excluded.restricted_to, quantity_mode = excluded.quantity_mode, size_chart_id = excluded.size_chart_id, axes = excluded.axes, active = excluded.active,
    extras = (coalesce(public.product_types.extras, '{}'::jsonb) - 'measureUnit' - 'measureMin' - 'measureStep' - 'priceRule') || v_extras;
end $$;
