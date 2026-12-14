-- Tell sellers outside Kenya how to pay. This text is shown on their application page once they are approved.
--
-- 1. Edit the three values below. "url" is optional (a card or invoice link, for example); use '' for none.
--    "instructions" can be several lines: bank name, account name, account number or IBAN, SWIFT/BIC, and what to put as the reference.
--    Tell them to use their application reference as the payment reference. Amounts on the page are in Kenya shillings (KES).
-- 2. Supabase dashboard > SQL Editor > paste this file > Run.
-- 3. When the money arrives, confirm it on the Payments page of the admin site with the bank or transfer reference (6 to 40 letters or digits).
-- Safe to run again. Do not commit real account details to this file.

insert into public.site_settings(key, value)
values ('payment_other', jsonb_build_object(
  'title', 'Pay by bank transfer or card',
  'instructions', E'Bank: ...\nAccount name: ...\nAccount number / IBAN: ...\nSWIFT / BIC: ...\nReference: use your application reference.',
  'url', ''))
on conflict (key) do update
  set value = excluded.value, updated_at = now();
