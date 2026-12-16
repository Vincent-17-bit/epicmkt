-- 0214_application_currency.sql
-- An applicant can say whether the shop prices in KES or USD. The choice is copied to businesses.currency when the shop goes live
-- (migration 0211 added that column). Existing and KES applications are unchanged: the column is null or 'KES'.
-- Rollback: alter table public.applications drop column currency;
alter table public.applications add column if not exists currency text
  check (currency is null or currency in ('KES', 'USD'));
