-- Thương Về: send the weekly letter every Saturday at 7:00 Vietnam time (00:00 UTC).
-- Run once in Supabase → SQL Editor, after deploying the weekly-letter function.
-- Replace PASTE_WEBHOOK_SECRET with the same text as the WEBHOOK_SECRET function secret.
-- The secret is kept in Supabase Vault, not in the cron job itself.

create table if not exists public.letter_log (
  ep int primary key,
  campaign bigint,
  sent_at timestamptz not null default now()
);
alter table public.letter_log enable row level security;

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('PASTE_WEBHOOK_SECRET', 'webhook_secret');

select cron.schedule(
  'weekly-letter',
  '0 0 * * 6',
  $$
  select net.http_post(
    url := 'https://lvjugxoilndaxbwobzrv.supabase.co/functions/v1/weekly-letter',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-webhook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'webhook_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- To check:   select * from cron.job_run_details order by start_time desc limit 5;
-- To stop:    select cron.unschedule('weekly-letter');
