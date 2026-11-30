-- ─────────────────────────────────────────────────────────────────────────────
-- What the eruv watches read is the site's own (Nov 29 2026, tracker 110,
-- step 2: eruvs become listings in the Eruv page).
--
-- An eruv's status and its map line are fields of the listing now
-- (src/lib/eruvFieldTypes.ts). A person sets where they're read from; what
-- the watches read (whether it's up and when it was checked, the line and
-- when it was read) goes in two keys, `eruvRead` and `lineRead`, each by
-- the field's key. They join the site's keys (SITE_STATE_KEYS,
-- src/lib/syncFields.ts; resourceState.test.ts holds the two lists
-- together), so an edit approved from an older read, or an admin's save,
-- can't roll a reading back, as with a confirmation.
--
-- Run in the Supabase SQL editor, dev then live, before the listings are
-- copied. Safe to run twice; nothing has these keys until then.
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
    'eruvRead', 'lineRead'
  ]::text[]
$$;

insert into public.migration_ran (name) values ('20240101000123_eruv_readings_are_site_state') on conflict (name) do nothing;
