-- What each nightly AI read used (Nov 29 2026, src/lib/aiReadLog.ts).
--
-- The nightly jobs cap their AI reads (MENU_READS_PER_RUN and the rest,
-- menuWatchRun.ts), and every night pages are left unread for want of
-- them. Nobody knew what a read costs, so the caps were a guess. One row
-- per AI read a nightly job made (watches, read-menus, look-again…): the
-- tokens the model reported, so a cap can be set from what a read costs.
--
--   run_id        the job_run it was made in; deleted with it (60 days)
--   job           that run's job
--   community_id  that run's community, null for a whole-site run
--   url           the page it read
--   reader        'menu' or 'schedule' (shul times, hours, a listing's page)
--   model         the model
--   ms            how long the model took
--   ok            false: the model answered with an error
--   input_tokens, cached_tokens, output_tokens  from the model's usage
--
-- Needs migration 086. Run in the Supabase SQL editor, dev then live. The
-- jobs work without it: the reads just aren't kept.
--
-- Server-only: RLS on, no policies, service_role grants alone.

create table if not exists public.ai_read (
  id            bigint generated always as identity primary key,
  run_id        uuid references public.job_run (id) on delete cascade,
  read_at       timestamptz not null default now(),
  job           text not null,
  community_id  text,
  url           text,
  reader        text not null,
  model         text,
  ms            integer not null,
  ok            boolean not null,
  input_tokens  integer,
  cached_tokens integer,
  output_tokens integer
);

create index if not exists ai_read_at on public.ai_read (job, read_at desc);
create index if not exists ai_read_run on public.ai_read (run_id);

alter table public.ai_read enable row level security;
grant select, insert, update, delete on public.ai_read to service_role;
grant usage, select on sequence public.ai_read_id_seq to service_role;

insert into public.migration_ran (name) values ('20240101000121_ai_read') on conflict (name) do nothing;
