-- ─────────────────────────────────────────────────────────────────────────────
-- The old hospital table goes (the user, Nov 29 2026: "let's retire that
-- table").
--
-- Four rows from the start of the project (HUP, CHOP, Jefferson, Temple),
-- with a name, a point and a time zone, and no admin screen to edit them.
-- Two things read it: the map, which pinned them on top of the Hospital
-- listings (so three hospitals were pinned twice), and the volunteer
-- form's "Where can you help?". A hospital is a listing like any other now:
-- the map pins the listings, and the form lists the listings in a hospital
-- kind of page (src/lib/hospitalChoices.ts). Nothing reads the table.
--
-- Run it after the code that stops reading the table is live: before
-- that, the site still asks for it and the layout's read fails (it falls
-- back to no hospitals, so nothing breaks, but Sentry hears about it).
--
-- Safe on any database: a database without the table changes nothing.
-- ─────────────────────────────────────────────────────────────────────────────

drop table if exists public.hospital;

insert into public.migration_ran (name) values ('20240101000122_drop_hospital_table') on conflict (name) do nothing;
