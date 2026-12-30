-- What the tests need that the seed's real content doesn't have. Loaded
-- after the seed by scripts/test-db.mjs (and so in every CI job), never on
-- a real project: each is something a community can set up but none of the
-- seeded ones has, so the test of it would only ever skip.
-- src/test/e2eSkips.test.ts is why: on the seed, a test that needs data
-- fails when it's missing (e2e/helpers.ts's needs()).

-- A second community visitors can open: caching.spec.ts's "each community
-- gets its own cache entry". The seed's other two are hidden.
update community set visible = true where slug = 'ues';

-- A category whose list is in closed groups (a pick-list field):
-- listing-detail.spec.ts's "a group opened … closes again".
update category set group_by = '{"kind": "field", "key": "d"}' where community_id = 'philly' and id = 'school';

-- A night the nightly jobs validated, yesterday at 1 AM in Philadelphia:
-- What changed's "Validated" row and its page (validated-nights.spec.ts).
-- The seed keeps no job runs.
insert into job_run (job, started_at, finished_at, ok, summary, community_id, kinds)
select
  'sync-hours',
  (date_trunc('day', now() at time zone 'America/New_York') - interval '1 day' + interval '1 hour') at time zone 'America/New_York',
  (date_trunc('day', now() at time zone 'America/New_York') - interval '1 day' + interval '1 hour 5 minutes') at time zone 'America/New_York',
  true,
  'Checked against Google.',
  'philly',
  jsonb_build_object('philly', jsonb_build_object('google', jsonb_build_object('of', count(*), 'read', count(*), 'validated', jsonb_agg(id))))
from (select id from resource where community_id = 'philly' and status = 'approved' order by id limit 3) r;

-- An Events page (boards N1–N8): a When and a Hosted by field, so its
-- listings are dated things, listed by day. The page every community has
-- (src/lib/eventsPage.ts, migration 133), shown here so e2e can open it; on
-- a real community it starts hidden. Two to come and one gone by, from
-- today, two hosted by a shul in the seed: events.spec.ts's "Events here"
-- and "Hosted by" links, and the page narrowed to one host.
insert into category (id, community_id, label, plural_label, icon, description, fields, sort_order, kind, has_address, has_phone, active, capabilities)
values (
  'events', 'philly', 'Event', 'Events', 'calendar', '',
  '[{"key":"when","type":"when","label":"When","renderAs":"row","required":true,"filterable":false,"showInHeader":true},
    {"key":"host","type":"host","label":"Hosted by","renderAs":"row","filterable":false},
    {"key":"d","type":"textarea","label":"About","renderAs":"row","filterable":false}]'::jsonb,
  95, 'listing', true, false, true,
  '{"add": true, "map": true, "edit": true, "report": true, "directorySearch": true}'::jsonb
)
on conflict (community_id, id) do update set active = true, icon = excluded.icon, fields = excluded.fields;

insert into resource (community_id, category, name, anchor_id, address, status, details, state)
select 'philly', 'events', v.name, 'all', v.address, 'approved',
  jsonb_build_object(
    'when', jsonb_build_object('date', to_char((now() at time zone 'America/New_York')::date + v.days, 'YYYY-MM-DD'), 'start', '19:30'),
    'host', case when v.hosted then jsonb_build_object('id', h.id, 'name', h.name) end,
    'd', 'A test event.'
  ),
  '{}'::jsonb
from (values
  ('Test Chanukah shiur', 2, true, '123 Old Lancaster Rd, Bala Cynwyd, PA 19004, USA'),
  ('Test menorah lighting', 9, true, 'Rittenhouse Square, Philadelphia, PA 19103, USA'),
  ('Test past lecture', -3, true, '123 Old Lancaster Rd, Bala Cynwyd, PA 19004, USA'),
  ('Test community carnival', 5, false, 'Rittenhouse Square, Philadelphia, PA 19103, USA')
) as v(name, days, hosted, address)
cross join (select id, name from resource where community_id = 'philly' and name = 'Lower Merion Synagogue' and status = 'approved') h;

-- The three certifier lists as live has them since Dec 28 to 29: rows on
-- the one list reader, named for their certifiers. The backup the seed was
-- made from predates the move, and the readers written for those rows are
-- deleted (Dec 30): a row left as it was is one the guide can't read.
update watch set kind = 'website', created_by = 'place list', label = v.certifier, page_hash = null
from (values
  ('https://keystone-k.org/establishments/', 'Keystone-K'),
  ('https://www.mekorhabracha.org/center-city', 'IKC'),
  ('https://www.kclkashrus.org/', 'KCL')
) as v(url, certifier)
where watch.community_id = 'philly' and watch.url = v.url;
