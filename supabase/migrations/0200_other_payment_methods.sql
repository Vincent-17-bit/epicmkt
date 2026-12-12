-- 0200_other_payment_methods.sql
-- Sellers outside Kenya cannot pay by M-Pesa. An admin can now describe another way to pay (bank transfer, a payment link, ...) in
-- site_settings key 'payment_other' (see supabase/set-payment-other.sql), and confirm a payment with any reference.
--
-- The payment reference used to have to be a 10-character M-Pesa code. It may now be 6 to 40 letters or digits; every old
-- 10-character code still passes. Safe to run more than once.

alter table public.payments drop constraint if exists payments_mpesa_code_check;
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.payments'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ilike '%mpesa_code%' loop
    execute format('alter table public.payments drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.payments
  add constraint payments_mpesa_code_check check (mpesa_code ~ '^[A-Z0-9]{6,40}$');
