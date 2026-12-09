# Cron runbook: turning the scheduled jobs on

Six jobs keep EpicMKT moving. Without them, queued SMS and email never leave, renewal reminders are never sent,
old proof uploads are never deleted, search suggestions go stale and late M-Pesa phone payments are not finished, and
nothing in the app fails loudly. The **Automation** page in the admin shows whether all six jobs are scheduled, active and
running, and lets the owner pause or run each one.

| Job | Runs | What it does |
| --- | --- | --- |
| `dispatch-messages` | every 2 minutes | Sends queued SMS and email, retries failures, holds promotions during quiet hours |
| `daily-lifecycle` | 04:00 UTC (07:00 Nairobi) | Queues renewal reminders, moves listings into grace and expiry |
| `fx-rates` | every 6 hours (00:20, 06:20, 12:20, 18:20 UTC) | Fetches USD exchange rates from two providers, stores one rate per enabled currency (refuses a >15% jump), so a visitor can see another currency's prices. Rates older than 72 hours are not used. Admin > health shows their age. Attribution to exchangerate-api.com is required by one provider |
| `proofs-purge` | 01:00 UTC (04:00 Nairobi) | Deletes proof uploads 90 days after their flag was resolved, and uploads that were never finalized |
| `media-gc` | every 10 minutes | Deletes from Cloudinary the pictures nothing points at any more (removed photos, replaced logos, deleted shops) and settles unfinished uploads. See `docs/cloudinary-images.md` |
| `search-rollups` | hourly at :57 | Rebuilds the type-ahead dictionary and the menu's trending searches (plain SQL inside the database, no function or secret). See `docs/catalog-scale.md` |
| `trending` | hourly at :02 | Rebuilds the stored trending lists, "Popular this week" and "Rising now" (one global list), from the permanent daily search summary. Every kind of search ranks in one list: store, product, flash sale, category. Plain SQL inside the database. Runs after `search-rollups` (at :57) because it reads the dictionary. A list older than 3 hours is not served (the live count is), and `select public.trending_status()` says so. See `docs/trending.md` |
| `pay-reconcile` | every 2 minutes | M-Pesa "Pay now" (STK Push): finishes Safaricom answers that were stored but not processed, asks Safaricom about prompts whose answer is late, expires prompts nobody answered. See `docs/PAYMENTS.md` |

The schedule is **not a migration** because it needs secrets that differ per project. Do this once per environment.

1. **Database > Extensions**: enable `pg_cron` and `pg_net`.
2. Set the function secret: `supabase secrets set CRON_SECRET=<long random string>`
3. In the SQL editor, store the same values in Vault:
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
   select vault.create_secret('<the same CRON_SECRET>', 'cron_secret');
   ```
4. Run `supabase/cron/schedule.sql` in the SQL editor. It is safe to run again, and it stops with a plain message if an extension or a Vault secret is missing. Before it, make sure the function secrets put messaging in live mode (`APP_ENV=production` or `MESSAGING_MODE=live`, plus `AT_API_KEY`, `AT_USERNAME`, `RESEND_API_KEY`, `MAIL_FROM`); otherwise the dispatcher marks messages sent without sending them.
5. Run `supabase/cron/verify.sql`. The last-run column on the Automation page only says the request was queued; `verify.sql` shows what the functions answered (200 is good, 401 is a secret mismatch, 404 is a function that is not deployed).
6. Open **Admin > Automation**. All six jobs should read Active. Press **Run now** on each and confirm the last run succeeds. A job missing from `cron.job` reads "Not scheduled": run `supabase/cron/schedule.sql` again.
7. To see what a job answered (and not only that the request was queued), use `supabase/cron/verify.sql`. For example `select status, return_message, start_time from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 'proofs-purge' order by start_time desc limit 5;`
   should show a succeeded run the morning after.

## If the page says something is wrong

- **Scheduler not installed**: step 1 was skipped.
- **Job not scheduled**: step 4 was skipped, or run on another project.
- **Last run failed**: usually the `CRON_SECRET` function secret and the `cron_secret` Vault value differ. Make them identical.
- **Messages waiting for a long time**: the job is paused or failing. Resume or run it, then check the SMS/email provider settings.
- **Run now says it is not configured**: the `project_url` or `cron_secret` Vault secrets are missing (step 3).

Pausing a job is deliberate and audited; the page shows it as Paused until someone resumes it.
