-- 0212: a made-to-measure (custom size) price keeps its cents, like every other price (see 0162 and 0207).
-- custom_size_valid accepted only whole numbers for price.base and price.perUnit. They now accept up to two decimals.
-- price.over is a size, not money, and stays a whole number. Patched in place; fails loudly if the text it replaces is not found. Safe to run again.
do $$
declare
  v_def text;
  v_new text;
begin
  select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'custom_size_valid';
  if position('{1,2}' in v_def) = 0 then
    v_new := replace(v_def, '(v_price ->> ''base'') !~ v_whole', '(v_price ->> ''base'') !~ ''^[0-9]{1,9}(\.[0-9]{1,2})?$''');
    v_new := replace(v_new, '(v_price ->> ''perUnit'') !~ v_whole', '(v_price ->> ''perUnit'') !~ ''^[0-9]{1,9}(\.[0-9]{1,2})?$''');
    if v_new = v_def then raise exception 'custom_size_valid: price checks not found'; end if;
    execute v_new;
  end if;
end $$;

-- Bulk price changes (a percentage up or down) rounded every price to a whole number and never went below 1. They now round to the
-- nearest cent (halves up) and never go below 0.01, so a USD shop's 4.50 is not turned into 5 and a KES price keeps its cents.
-- Only this small pure function changes; the bulk action that calls it is untouched.
create or replace function public.seller_scale_price(p_value numeric, p_tenths integer) returns numeric
language sql immutable as
$$ select case when p_value is null then null
  else greatest(0.01, floor((round(p_value * 100) * (1000 + p_tenths) + 500) / 1000.0) / 100.0) end $$;
