-- ─────────────────────────────────────────────────────────────────────────────
-- Every page is a page of places, except Zmanim (tracker 110; the user,
-- Nov 30 2026: "every category is a listing except zmanim. Map isn't a
-- category anymore. Hospital is a listing. And eruv is a listing").
--
-- • An Eruv page ('eruv') becomes a plain page of places ('listing'). Its
--   Status and Map are fields; the site finds them by the field, on any
--   page. Its place kind stays Eruvs (set here where it was blank).
-- • The Map row goes. The map just exists; the one thing the row held, how
--   far the map zooms out to fit, moves to site_settings.map_zoom_radius_miles
--   (back where it was before migration 029, copied from each community's
--   Map row).
-- • The Jewish medical resources row ('medical') goes: nothing has drawn it
--   since the hospitals became places. A row that somehow holds places
--   becomes a page of places instead, so no place is left without a page.
-- • Home sections drop the fixed card ids 'medical' and 'map', and 'eruv'
--   becomes that community's Eruv page's own id, as every card is.
-- • category.map_zoom_radius_miles goes; kind allows 'listing' and 'zmanim'
--   only, and one Zmanim per community.
--
-- Run it after the code that reads map_zoom_radius_miles from site_settings
-- is live (PR for claude/drop-eruv-table): before that, the live map would
-- lose its zoom cap and the Eruv page its old screen. Dev, then live.
--
-- Safe on any database, and to run twice.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.site_settings add column if not exists map_zoom_radius_miles numeric;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'category' and column_name = 'map_zoom_radius_miles') then
    execute $q$
      update public.site_settings s
         set map_zoom_radius_miles = c.map_zoom_radius_miles
        from public.category c
       where c.community_id = s.community_id
         and c.kind = 'map'
         and c.map_zoom_radius_miles is not null
         and s.map_zoom_radius_miles is null
    $q$;
  end if;
end $$;

-- Home cards: 'eruv' → the community's Eruv page's id (before its kind changes).
update public.home_section h
   set card_ids = (
     select coalesce(jsonb_agg(to_jsonb(coalesce(e.id, v.id)) order by v.n), '[]'::jsonb)
       from jsonb_array_elements_text(h.card_ids) with ordinality as v(id, n)
       left join lateral (
         select c.id from public.category c
          where v.id = 'eruv' and c.community_id = h.community_id and c.kind = 'eruv'
          limit 1
       ) e on true
      where v.id not in ('medical', 'map')
        and (v.id <> 'eruv' or e.id is not null)
   )
 where card_ids ?| array['eruv', 'medical', 'map'];

update public.site_settings
   set featured_card_ids = array_remove(array_remove(featured_card_ids, 'medical'), 'map')
 where featured_card_ids && array['medical', 'map'];

-- Eruvs is a place kind now (placeKinds.ts); 088's check didn't know it.
alter table public.category drop constraint if exists category_place_kind_check;
alter table public.category add constraint category_place_kind_check
  check (place_kind is null or place_kind in ('shuls', 'food', 'groceries', 'mikvahs', 'hotels', 'hospitals', 'eruvs', 'plain'));

update public.category
   set kind = 'listing', place_kind = coalesce(place_kind, 'eruvs')
 where kind = 'eruv';

update public.category c
   set kind = 'listing'
 where c.kind = 'medical'
   and exists (select 1 from public.resource r where r.community_id = c.community_id and r.category = c.id);

delete from public.category where kind in ('map', 'medical');

alter table public.category drop column if exists map_zoom_radius_miles;

alter table public.category drop constraint if exists category_kind_check;
alter table public.category add constraint category_kind_check check (kind in ('listing', 'zmanim'));

drop index if exists public.category_kind_singleton;
create unique index if not exists category_kind_singleton on public.category (community_id, kind) where kind = 'zmanim';

insert into public.migration_ran (name) values ('20240101000125_listing_and_zmanim_only') on conflict (name) do nothing;
