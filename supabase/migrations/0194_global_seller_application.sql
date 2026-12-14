-- 0194_global_seller_application.sql
-- The seller application is no longer Kenya-only. Any government photo ID from any country is accepted, the Kenya-specific
-- permit / KRA PIN / county fields are no longer asked, and the address is country + region + city.
--
-- Everything here only WIDENS what the table accepts, so existing applications are untouched and still read back.
-- Safe to run more than once.

-- 1. ID: any country, four document kinds. maisha_card stays valid for rows already stored.
do $$
declare
  c record;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'public.applications'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%owner_id_type%'
  loop
    execute format('alter table public.applications drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.applications
  add constraint applications_owner_id_type_check
  check (owner_id_type in ('national_id', 'maisha_card', 'passport', 'drivers_licence', 'residence_permit'));

alter table public.applications add column if not exists owner_id_country text
  check (owner_id_country is null or owner_id_country ~ '^[A-Z]{2}$');

-- 2. Business: a generic tax ID next to the optional registration number.
alter table public.applications add column if not exists tax_id text;

-- 3. Address: country and region. `county` stays (it now holds the region) so older code and rows keep working.
alter table public.applications add column if not exists country text
  check (country is null or country ~ '^[A-Z]{2}$');
alter table public.applications add column if not exists region text;
alter table public.applications alter column county drop not null;

-- 4. Kenya-only requirements are no longer collected on new applications.
alter table public.applications alter column sbp_number drop not null;
alter table public.applications alter column sbp_expiry drop not null;

-- 5. Rows sent before this change were all Kenyan.
update public.applications
   set country = 'KE', region = coalesce(region, county)
 where country is null;
update public.applications
   set owner_id_country = 'KE'
 where owner_id_country is null
   and owner_id_type in ('national_id', 'maisha_card'); -- a passport could be from anywhere, so it is left blank
update public.applications
   set tax_id = kra_pin
 where tax_id is null and kra_pin is not null;

-- 6. Live shops remember their country too.
alter table public.businesses add column if not exists country text
  check (country is null or country ~ '^[A-Z]{2}$');
update public.businesses set country = 'KE' where country is null;
