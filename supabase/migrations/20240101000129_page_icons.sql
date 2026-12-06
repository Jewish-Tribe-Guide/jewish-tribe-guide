-- ─────────────────────────────────────────────────────────────────────────────
-- Every page gets its icon as a pick (tracker 111 step 7, board J3).
--
-- A page's icon is its admin's pick from the site's line icons
-- (src/lib/pageIcon.ts). Pages from before held an emoji there and drew
-- their kind's icon instead; this saves that icon as their pick, so the
-- kind can go (migration 130). A page with an Eruvs kind gets the rings;
-- one whose kind has an icon gets it; else its id's, if the id is one;
-- else the squares.
--
-- Run in the Supabase SQL editor, dev then live, any time: the live code no
-- longer draws `icon`'s emoji, and this branch's code draws the pick.
-- Safe to run twice. Only `category.icon` changes.
-- ─────────────────────────────────────────────────────────────────────────────

-- Dec 5: 'calendar' added to both lists (the Events page's icon), so running
-- this again never resets it. Where it already ran, the change does nothing.

update public.category
set icon = case
  when place_kind = 'shuls' then 'synagogue'
  when place_kind = 'food' then 'restaurant'
  when place_kind = 'groceries' then 'grocery'
  when place_kind = 'mikvahs' then 'mikvah'
  when place_kind = 'hotels' then 'hotel'
  when place_kind = 'hospitals' then 'hospital'
  when place_kind = 'eruvs' then 'eruv'
  when id in ('restaurant', 'grocery', 'hotel', 'mikvah', 'synagogue', 'hospital', 'childcare', 'school',
              'eruv', 'whatsapp', 'young-professional', 'cemetery', 'zmanim', 'calendar', 'squares') then id
  else 'squares'
end
where icon is null
   or icon not in ('restaurant', 'grocery', 'hotel', 'mikvah', 'synagogue', 'hospital', 'childcare', 'school',
                   'eruv', 'whatsapp', 'young-professional', 'cemetery', 'zmanim', 'calendar', 'squares');

insert into public.migration_ran (name) values ('20240101000129_page_icons') on conflict (name) do nothing;
