create or replace function public.photo_match_restricted_name(p_name text, p_group text default '')
returns boolean
language sql
immutable
set search_path = public
as $$
  select
    coalesce(p_name, '') ~* '\m(pharmac[a-z]*|chemists?|drugstores?|drugs?|medicines?|medications?|medicinal|ointments?|syrups?|first aid|supplements?)\M'
    or (
      coalesce(p_name, '') ~* '\mtablets?\M'
      and coalesce(p_name, '') !~* '\m(stand|case|cover|holder|mount|stylus|charger|screen|pc|computer|android|ipad|galaxy tab|windows)\M'
      and coalesce(p_group, '') !~* '(electronic|computer|phone|gadget)'
    )
    or (
      coalesce(p_name, '') ~* '\mcapsules?\M'
      and coalesce(p_name, '') !~* '\m(coffee|espresso|nespresso|machine|pod|pods|maker|storage|toy|time)\M'
    )
    or (
      coalesce(p_name, '') ~* '\mvitamins?\M'
      and coalesce(p_name, '') !~* '\m(serum|cream|lotion|shampoo|conditioner|face|skin|hair|cleanser|mask|toner)\M'
    );
$$;

update public.product_types
set photo_match_restricted = false
where coalesce(name, '') ~* '(pharmac|chemist|medicine|drug|tablet|capsule|syrup|ointment|vitamin|supplement|first aid)';

update public.categories
set photo_match_restricted = false
where (name || ' ' || id) ~* '(pharmac|chemist|medicine|drug|tablet|capsule|syrup|ointment|vitamin|supplement|first aid)';

update public.product_types pt
set photo_match_restricted = true
where public.photo_match_restricted_name(
  pt.name,
  coalesce((select string_agg(c.grp || ' ' || c.name, ' ') from public.categories c where c.id = any (pt.category_ids)), '')
);

update public.categories
set photo_match_restricted = true
where public.photo_match_restricted_name(name || ' ' || replace(id, '-', ' '), grp);

revoke all on function public.photo_match_restricted_name(text, text) from public, anon, authenticated;
grant execute on function public.photo_match_restricted_name(text, text) to service_role;
