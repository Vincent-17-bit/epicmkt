-- 0207: quantity prices (price tiers) keep their cents, like every other price (see 0162).
-- price_tiers_valid refused any tier price that was not a whole amount of 1 or more. It now accepts up to two decimals, from 0.01.
-- Patched in place so the rest of the function is untouched; it fails loudly if the text it replaces is not found. Safe to run again.
do $$
declare
  v_def text;
  v_new text;
begin
  select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'price_tiers_valid';
  if position('round(v_price, 2)' in v_def) = 0 then
    v_new := replace(v_def, 'v_price < 1 or v_price > 9999999999 or v_price <> trunc(v_price)', 'v_price < 0.01 or v_price > 9999999999.99 or v_price <> round(v_price, 2)');
    if v_new = v_def then raise exception 'price_tiers_valid: price check not found'; end if;
    execute v_new;
  end if;
end $$;
