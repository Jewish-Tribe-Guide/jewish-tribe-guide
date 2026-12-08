-- An event's own page (board E1, Dec 8): a link field on the Events page,
-- labelled Event page, which the events watch fills from the calendar and a
-- listing shows as a round button beside Directions and Share. New
-- communities get it from EVENTS_PAGE in src/lib/eventsPage.ts; this adds it
-- to the pages that exist (eventsPage.test.ts checks they agree).
--
-- Only to a page with a When field and no link field yet: the watch fills
-- a page's one link field, so a page with one already keeps it as it is.
-- Run in the Supabase SQL editor, dev then live, AFTER the code that fills
-- it has deployed. Running it twice adds nothing.

update public.category p
set fields = p.fields || '[{"key":"link","type":"url","label":"Event page","renderAs":"row","filterable":false}]'::jsonb
where exists (select 1 from jsonb_array_elements(p.fields) f where f->>'type' = 'when')
  and not exists (select 1 from jsonb_array_elements(p.fields) f where f->>'type' = 'url' or f->>'key' = 'link');

insert into public.migration_ran (name) values ('20240101000136_event_page_link') on conflict (name) do nothing;
