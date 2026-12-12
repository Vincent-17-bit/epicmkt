-- 0201_application_timezone.sql
-- Opening hours follow the shop's own clock (businesses.timezone). A new shop used to get Nairobi time whatever country it was in.
-- The application now records the applicant's device time zone, and the shop is created with it. Older rows keep NULL, which
-- leaves the existing default in place. Safe to run more than once.

alter table public.applications add column if not exists timezone text
  check (timezone is null or length(timezone) <= 64);
