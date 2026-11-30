-- Read-only. Paste into the Supabase SQL editor: one row per migration 0165 to 0171, saying if it is applied and what is missing.
with fn as (
  select p.proname, string_agg(p.prosrc, ' ') as src
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
   group by p.proname
),
measured(id) as (
  values ('hotel-room'), ('hostel-bed'), ('property-rental'), ('commercial-space-rental'), ('towing-recovery'),
         ('passenger-ride'), ('freight-haulage'), ('tuition-lessons'), ('computer-music-classes'), ('sauna-steam'),
         ('meat-by-weight'), ('produce'), ('rope-wire-by-metre'), ('laundry-by-weight'), ('fabric-by-metre'),
         ('processed-meat'), ('offal-bones'), ('fish'), ('mama-mboga-produce'), ('milling-service')
),
migrations(mig, file, what) as (
  values
    ('0165', '0165_log_search_always_records.sql', 'Searches are recorded even when the request has no client address header'),
    ('0166', '0166_trending_store_logo.sql', 'Trending shows a store''s logo, never a product picture'),
    ('0167', '0167_catalogue_local_shops.sql', 'Product types for loose cereals and flour, and water sold by the litre'),
    ('0168', '0168_admin_flag_attachments.sql', 'The admin flags list carries each flag''s proof attachments'),
    ('0169', '0169_seller_deletion_request.sql', 'Seller shop deletion is a request that admin approves or declines'),
    ('0170', '0170_measured_by_time_and_distance.sql', 'Stays, rentals, rides and lessons are measured, and every measured type has a minimum and step'),
    ('0171', '0171_product_type_measure_settings.sql', 'The admin product type save carries unit, minimum, step and price rule')
),
checks(mig, problem) as (
  select * from (values
    ('0165', case when exists (select 1 from fn where proname = 'log_search' and position('x-forwarded-for' in src) > 0)
                  then null else 'log_search still returns silently without a client address header' end),
    ('0166', case when exists (select 1 from fn where proname = 'search_trending_resolve' and position('logo_path' in src) > 0)
                  then null else 'search_trending_resolve still shows a product picture for a store' end),
    ('0167', case when (select count(*) from public.departments where id in ('food-drink', 'water-energy')) = 2
                  then null else 'the departments food-drink and water-energy are missing' end),
    ('0167', case when (select count(*) from public.product_types where id in ('loose-cereals-pulses', 'water-by-litre')) = 2
                  then null else 'the product types loose-cereals-pulses and water-by-litre are missing' end),
    ('0168', case when exists (select 1 from fn where proname = 'admin_flags_query' and position('flag_attachments' in src) > 0)
                  then null else 'admin_flags_query does not return proof attachments' end),
    ('0169', case when exists (select 1 from information_schema.columns
                                where table_schema = 'public' and table_name = 'businesses' and column_name = 'deletion_prev_status')
                  then null else 'column businesses.deletion_prev_status is missing' end),
    ('0169', case when exists (select 1 from pg_constraint c where c.conrelid = 'public.businesses'::regclass and c.contype = 'c'
                                and pg_get_constraintdef(c.oid) like '%deletion_requested%')
                  then null else 'businesses.status does not allow deletion_requested' end),
    ('0169', case when (select count(*) from fn where proname in ('seller_cancel_deletion', 'deletion_request_settle', 'deletion_requests_expire')) = 3
                  then null else 'a deletion function is missing (seller_cancel_deletion, deletion_request_settle or deletion_requests_expire)' end),
    ('0169', case when exists (select 1 from fn where proname = 'admin_job_names' and position('deletion-expiry' in src) > 0)
                  then null else 'the deletion-expiry job is not listed in admin_job_names' end),
    ('0171', case when exists (select 1 from fn where proname = 'product_type_body' and position('measureUnit' in src) > 0)
                  then null else 'product_type_body drops the measure settings' end),
    ('0171', case when exists (select 1 from fn where proname = 'admin_check_product_type' and position('invalid_measure_unit' in src) > 0)
                  then null else 'admin_check_product_type does not check the measure settings' end)
  ) v(mig, problem)
  union all
  select '0170', case when exists (select 1 from public.product_types t where t.id = m.id and t.extras ? 'measureUnit')
                      then null else m.id || ' has no measure unit' end
    from measured m
)
select m.mig as migration,
       case when count(c.problem) = 0 then 'applied'
            when count(c.problem) = count(*) then 'NOT applied'
            else 'PARTLY applied' end as status,
       m.what,
       coalesce(string_agg(c.problem, '; ' order by c.problem), 'nothing missing') as missing,
       case when count(c.problem) = 0 then '' else m.file end as run_this_file
  from migrations m
  join checks c on c.mig = m.mig
 group by m.mig, m.file, m.what
 order by m.mig;
