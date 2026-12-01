-- ─────────────────────────────────────────────────────────────────────────────
-- A category has no kind of place any more (tracker 111 step 7).
--
-- Everything that went by `place_kind` now goes by a page's fields (a
-- Minyanim field, an eruv Status, a hechsher, bikur cholim contacts) or by
-- what its places are on Google, and its icon is the admin's pick
-- (migration 129). Nothing reads or saves the column.
--
-- Run in the Supabase SQL editor, dev then live, AFTER 129 and after the
-- code that stops saving it is live (the code before it sends place_kind on
-- a save, which would then fail). Safe to run twice.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.category drop constraint if exists category_place_kind_check;
alter table public.category drop column if exists place_kind;

insert into public.migration_ran (name) values ('20240101000130_drop_place_kind') on conflict (name) do nothing;
