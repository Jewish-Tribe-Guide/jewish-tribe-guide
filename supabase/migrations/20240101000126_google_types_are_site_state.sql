-- ─────────────────────────────────────────────────────────────────────────────
-- What Google says a place is joins the site's keys (Dec 1 2026, tracker
-- 111: what a place is comes from the place, not the page it's on).
--
-- The Google sync now saves Google's types on each listing it asks about
-- (`googleTypes`: `synagogue`, `restaurant`, `grocery_store`…), every
-- night, with the business status. Google's, never a person's, so it
-- joins the site's keys (SITE_STATE_KEYS, src/lib/syncFields.ts;
-- resourceState.test.ts holds the two lists together): an edit can't
-- wipe or set it, and only the sync's own write changes it.
--
-- Run in the Supabase SQL editor, dev then live, any time after the code
-- is live. Safe to run twice. Until it runs, `googleTypes` is an ordinary
-- key of `details`; the next night's sync (which stamps every place it
-- asks) fires the trigger that copies it into `state`.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.site_state_keys()
returns text[]
language sql
immutable
as $$
  select array[
    'googleSyncedAt', 'googleKept', 'notOnGoogle', 'googleWrong', 'googleCheck',
    'googleStopped', 'googleStatusCheckedAt', 'lastSyncError', 'lastSyncFailedAt',
    'businessStatus', 'businessStatusBefore', 'businessStatusChangedAt',
    'businessStatusOverride', 'businessStatusKeptAt', 'verifiedPlaceId', 'legacyId',
    'itemSeen', 'itemGone', 'itemMenu', 'sectionConfirmed', 'sectionFrom',
    'confirmedAt', 'confirmedFrom', 'confirmedBy', 'googleFields',
    'eruvRead', 'lineRead', 'googleTypes'
  ]::text[]
$$;

insert into public.migration_ran (name) values ('20240101000126_google_types_are_site_state') on conflict (name) do nothing;
