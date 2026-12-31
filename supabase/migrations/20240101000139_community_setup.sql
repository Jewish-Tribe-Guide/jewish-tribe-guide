-- Setting up a new community (Dec 31, boards W1-W5 on "Setting up a city";
-- docs/design.md, step 4). One row for each community being set up:
--
--   finding               where the finder is: the shuls, lists and mikvahs it
--                         has found, and which are read (citySetup.ts). Null
--                         when nothing was looked for.
--   busy_until            a stretch of the finder is working until then, so a
--                         second never works beside it. One cut off is taken up
--                         again once this has passed.
--   finished_at           the finder is through.
--   categories_chosen_at  the admin pressed Done on Choose your categories.
--
-- Run in the Supabase SQL editor, dev then live, BEFORE the code that uses it
-- deploys: without it a new community is made as before, with nothing found
-- for it. Running it twice changes nothing.

create table if not exists public.community_setup (
  community_id          text primary key,
  finding               jsonb,
  busy_until            timestamptz,
  finished_at           timestamptz,
  categories_chosen_at  timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

alter table public.community_setup enable row level security;
grant select, insert, update, delete on public.community_setup to service_role;

insert into public.migration_ran (name) values ('20240101000139_community_setup') on conflict (name) do nothing;
