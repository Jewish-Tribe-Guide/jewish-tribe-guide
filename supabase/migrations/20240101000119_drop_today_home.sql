-- ─────────────────────────────────────────────────────────────────────────────
-- The Today home is gone (the user, Nov 28 2026): its two settings go too.
--
-- Migration 067 added three columns. Two were the Today home's alone:
--   home_style    which home visitors got ('classic' or 'today')
--   today_hidden  the Today blocks an admin had turned off
-- Nothing reads or writes them since it was removed.
--
-- The third, before_candle_items, stays: it is Right now's Shabbos shopping
-- list (SiteSettings.beforeCandleItems).
--
-- Safe on any database: on one that never ran 067 this changes nothing, and
-- one that runs 067 later loses these two again here.
-- ─────────────────────────────────────────────────────────────────────────────

alter table site_settings drop constraint if exists site_settings_home_style_check;
alter table site_settings drop column if exists home_style;
alter table site_settings drop column if exists today_hidden;

insert into public.migration_ran (name) values ('20240101000119_drop_today_home') on conflict (name) do nothing;
