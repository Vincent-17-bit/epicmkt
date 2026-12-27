-- 0224: the M-Pesa helpers are for the payment code only. They were created without a grant list, so PostgreSQL
-- let every visitor call them: queue an SMS with any text to any number, and look up applications and businesses
-- by reference or payer phone. Safe to re-run.
revoke execute on function
  public.mpesa_queue_sms(uuid, uuid, text, text, text),
  public.mpesa_resolve(text, text),
  public.mpesa_suggest(text, text),
  public.mpesa_candidate(text, uuid, text),
  public.entity_has_phone(text, uuid, text)
from public, anon, authenticated;

grant execute on function
  public.mpesa_queue_sms(uuid, uuid, text, text, text),
  public.mpesa_resolve(text, text),
  public.mpesa_suggest(text, text),
  public.mpesa_candidate(text, uuid, text),
  public.entity_has_phone(text, uuid, text)
to service_role;
