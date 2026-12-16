-- 0206: browse and search know each shop's country.
-- Until now browse grouped shops by "county", which for a shop outside Kenya was just its region name with no country. This adds
-- the shop's ISO country code (businesses.country, set when the shop was activated) to the public view and to the two snapshot
-- functions, so the site can browse country -> region -> town anywhere in the world.
-- Only a column that is already stored is exposed; the code is not private. Safe to run more than once; it fails loudly rather
-- than silently skipping if a definition has changed.

do $$
declare
  v_def text;
  v_at integer;
begin
  select pg_get_viewdef('public.public_businesses'::regclass) into strict v_def;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'public_businesses' and column_name = 'country') then
    v_def := rtrim(btrim(v_def), ';');
    v_at := length(v_def) - position(reverse(' FROM businesses b') in reverse(v_def)) - length(' FROM businesses b') + 2;
    if v_at < 1 or substr(v_def, v_at, length(' FROM businesses b')) <> ' FROM businesses b' then raise exception 'public_businesses: outer FROM not found'; end if;
    v_def := substr(v_def, 1, v_at - 1) || ', b.country' || substr(v_def, v_at);
    execute 'create or replace view public.public_businesses with (security_barrier = true) as ' || v_def;
  end if;
end $$;

revoke all on public.public_businesses from public;
grant select on public.public_businesses to anon, authenticated, service_role;

do $$
declare
  v_def text;
  v_new text;
begin
  select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'browse_snapshot';
  if position('timezone, country' in v_def) = 0 then
    v_new := replace(v_def, 'exceptions, timezone', 'exceptions, timezone, country');
    if v_new = v_def then raise exception 'browse_snapshot: business column list not found'; end if;
    execute v_new;
  end if;

  select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'products_snapshot';
  if position('timezone, country' in v_def) = 0 then
    v_new := replace(v_def, 'exceptions, timezone', 'exceptions, timezone, country');
    if v_new = v_def then raise exception 'products_snapshot: business column list not found'; end if;
    execute v_new;
  end if;
end $$;
