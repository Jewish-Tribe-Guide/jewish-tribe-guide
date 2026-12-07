-- Events, a page every community has (Dec 5). An event is its own listing
-- on a page with a When field, edited like any listing. New communities get
-- the page when they're made (addMissingSiteScreens, eventsPage.ts); this
-- gives it to the ones that exist, HIDDEN, so nothing changes for visitors
-- until an admin turns it on.
--
-- Skipped for a community that already has a page with a When field, or a
-- page with the id 'events'. Its fields must match EVENTS_PAGE in
-- src/lib/eventsPage.ts (eventsPage.test.ts checks).
--
-- Run in the Supabase SQL editor, dev then live, AFTER the code that reads
-- When and Hosted by fields has deployed (a page with them would otherwise
-- show its fields as plain text once turned on). Running it twice adds
-- nothing.

insert into public.category (id, community_id, label, plural_label, icon, description, fields, sort_order, kind, has_address, has_phone, active, capabilities)
select
  'events', c.slug, 'Event', 'Events', 'calendar', '',
  '[{"key":"when","type":"when","label":"When","renderAs":"row","required":true,"filterable":false,"showInHeader":true},
    {"key":"host","type":"host","label":"Hosted by","renderAs":"row","filterable":false},
    {"key":"d","type":"textarea","label":"About","renderAs":"row","filterable":false}]'::jsonb,
  95, 'listing', true, false, false,
  '{"add":true,"map":true,"edit":true,"report":true,"directorySearch":true}'::jsonb
from public.community c
where not exists (
  select 1 from public.category p
  where p.community_id = c.slug
    and (p.id = 'events' or exists (select 1 from jsonb_array_elements(p.fields) f where f->>'type' = 'when'))
);

insert into public.migration_ran (name) values ('20240101000133_events_page') on conflict (name) do nothing;
