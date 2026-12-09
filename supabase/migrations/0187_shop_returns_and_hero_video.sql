alter table public.businesses add column if not exists returns_policy text;
alter table public.businesses add column if not exists hero_video_path text;

do $$
declare
  v_def text;
  v_at integer;
begin
  select pg_get_viewdef('public.public_businesses'::regclass) into strict v_def;
  if position('returns_policy' in v_def) > 0 then return; end if;
  v_def := rtrim(btrim(v_def), ';');
  v_at := length(v_def) - position(reverse(' FROM businesses b') in reverse(v_def)) - length(' FROM businesses b') + 2;
  if v_at < 1 or substr(v_def, v_at, length(' FROM businesses b')) <> ' FROM businesses b' then raise exception 'public_businesses: outer FROM not found'; end if;
  v_def := substr(v_def, 1, v_at - 1) || ', b.announcement, b.returns_policy, b.hero_video_path' || substr(v_def, v_at);
  execute 'create or replace view public.public_businesses with (security_barrier = true) as ' || v_def;
end $$;

revoke all on public.public_businesses from public;
grant select on public.public_businesses to anon, authenticated, service_role;
