-- ─────────────────────────────────────────────────────────────────────────────
-- The old eruv table goes (tracker 110; the user, Nov 30 2026).
--
-- Each eruv is a listing on the Eruv page since Nov 30: its status and map
-- are the page's Status and Map fields, and the watches read and write the
-- listing (eruvStore.ts). The copy carried every column the site used.
-- Left behind, and nothing reads them: sort_order (the page sorts as every
-- category page does), line_color (the map colours a line by its status;
-- only Northeast had one), and who approved a map line in October.
--
-- delete_category (migration 109) deleted from this table when the Eruv
-- page was deleted. It's rewritten here without that: the eruvim are the
-- page's listings, which it already deletes. p_eruv keeps its name and now
-- means only "and the eruv watch's website watches".
--
-- Run it after the code that stops reading the table is live (PR for
-- claude/drop-eruv-table): before that, deleting the Eruv page counts this
-- table and would fail. Dev, then live.
--
-- Safe on any database, and to run twice.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.delete_category(p_community text, p_id text, p_eruv boolean, p_watch_creator text)
returns void
language plpgsql
as $$
begin
  delete from public.resource where community_id = p_community and category = p_id;
  if p_eruv then
    delete from public.watch where community_id = p_community and created_by = p_watch_creator;
  end if;
  delete from public.category where community_id = p_community and id = p_id;
end $$;

drop table if exists public.eruv;

insert into public.migration_ran (name) values ('20240101000124_drop_eruv_table') on conflict (name) do nothing;
