-- Hiding a place (Dec 8, boards S1-S4 on the Hide a listing canvas): an
-- admin switches a place off the site without archiving it, say until its
-- delivery details are checked. When it was switched off; null is on.
--
-- A hidden place is still 'approved': its watches keep reading it and an
-- admin edits it as before. Every public read leaves it out
-- (listApprovedResources and the few reads beside it; hiddenPlaces.test.ts).
--
-- Run in the Supabase SQL editor, dev then live, BEFORE the code that reads
-- it deploys: that code asks for the column. Running it twice adds nothing.

alter table public.resource add column if not exists hidden_at timestamptz;

insert into public.migration_ran (name) values ('20240101000137_hidden_places') on conflict (name) do nothing;
