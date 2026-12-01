-- ─────────────────────────────────────────────────────────────────────────────
-- A hospital's bikur cholim help is one field, its sections Refuah's (Dec 1
-- 2026, tracker 111, boards K1-K3).
--
-- Until now a hospital page had six Contacts fields, one per kind of help
-- Refuah lists (Who to call, Pantry, Food packages, A place to stay, Rides,
-- Also), so a kind Refuah added had nowhere to go. This folds them into one,
-- `bikur_cholim`, each entry carrying its section:
--
--   category.fields         the six become one "Bikur cholim help" field,
--                           where the first of them was
--   category.listing_parts  the boxes holding them become one box, and the
--                           Shabbos card keeps its place after it
--   resource.details        each listing's six lists become one, in the same
--                           order, each entry with `section` (its old key)
--                           and `source: "Refuah"` when its watch remembers
--                           it came from Refuah (last_check.refuahHad);
--                           the box's date (sectionConfirmed) and who gave
--                           it (sectionFrom) are the latest of the six's
--
-- Run in the Supabase SQL editor, dev then live, AFTER the code that reads
-- `bikur_cholim` is live: before it, a hospital listing would show nothing
-- under Bikur cholim. Safe to run twice: each step only touches rows that
-- still have one of the six.
-- ─────────────────────────────────────────────────────────────────────────────

begin;

-- The box dates are the site's own state (`resource.state`, migration 112),
-- which a write keeps unless it says it writes them: each update below
-- turns that on before and off after.

-- The six keys, in the order the listing showed them.
create temporary table bc_legacy (key text primary key, n int) on commit drop;
insert into bc_legacy values
  ('liaisons', 1), ('pantry', 2), ('food_packages', 3),
  ('accommodations', 4), ('transportation', 5), ('miscellaneous', 6);

-- ── The listings ─────────────────────────────────────────────────────────────

-- Who gave the box's date: the one of the six whose date is the latest.
select set_config('jpc.writes_site_state', 'on', true);
update public.resource r
set details = jsonb_set(
  r.details,
  '{sectionFrom}',
  ((r.details->'sectionFrom') - array(select key from bc_legacy))
    || coalesce((
      select jsonb_build_object('bikur_cholim', r.details->'sectionFrom'->l.key)
      from bc_legacy l
      where r.details->'sectionFrom' ? l.key
        and r.details->'sectionConfirmed'->>l.key is not null
        and r.details->'sectionFrom'->l.key->>'at' = r.details->'sectionConfirmed'->>l.key
        and not (r.details->'sectionConfirmed' ? 'bikur_cholim'
                 and (r.details->'sectionConfirmed'->>'bikur_cholim')::timestamptz >= (r.details->'sectionConfirmed'->>l.key)::timestamptz)
      order by (r.details->'sectionConfirmed'->>l.key)::timestamptz desc
      limit 1
    ), '{}'::jsonb)
)
where jsonb_typeof(r.details->'sectionFrom') = 'object'
  and r.details->'sectionFrom' ?| array(select key from bc_legacy);
select set_config('jpc.writes_site_state', '', true);

-- The box's date: the latest of the six's.
select set_config('jpc.writes_site_state', 'on', true);
update public.resource r
set details = jsonb_set(
  r.details,
  '{sectionConfirmed}',
  ((r.details->'sectionConfirmed') - array(select key from bc_legacy))
    || coalesce((
      select jsonb_build_object('bikur_cholim', d.v)
      from (
        select r.details->'sectionConfirmed'->>l.key as v from bc_legacy l where r.details->'sectionConfirmed' ? l.key
        union all
        select r.details->'sectionConfirmed'->>'bikur_cholim' where r.details->'sectionConfirmed' ? 'bikur_cholim'
      ) d
      order by d.v::timestamptz desc
      limit 1
    ), '{}'::jsonb)
)
where jsonb_typeof(r.details->'sectionConfirmed') = 'object'
  and r.details->'sectionConfirmed' ?| array(select key from bc_legacy);
select set_config('jpc.writes_site_state', '', true);

-- The entries: one list, each with its section, Refuah's marked as such.
select set_config('jpc.writes_site_state', 'on', true);
update public.resource r
set details = (r.details - array(select key from bc_legacy))
  || jsonb_build_object('bikur_cholim',
       (case when jsonb_typeof(r.details->'bikur_cholim') = 'array' then r.details->'bikur_cholim' else '[]'::jsonb end)
       || coalesce((
         select jsonb_agg(
           e || jsonb_build_object('section', l.key)
             || case when exists (
                  select 1
                  from public.watch w,
                       jsonb_array_elements_text(case when jsonb_typeof(w.last_check->'refuahHad') = 'array' then w.last_check->'refuahHad' else '[]'::jsonb end) h
                  where w.resource_id = r.id
                    and h = l.key || ':' || regexp_replace(lower(coalesce(e->>'name', '')), '[^a-z0-9]+', '', 'g')
                ) then '{"source":"Refuah"}'::jsonb else '{}'::jsonb end
           order by l.n, t.i)
         from bc_legacy l,
              jsonb_array_elements(case when jsonb_typeof(r.details->l.key) = 'array' then r.details->l.key else '[]'::jsonb end) with ordinality t(e, i)
         where jsonb_typeof(e) = 'object'
       ), '[]'::jsonb))
where r.details ?| array(select key from bc_legacy)
  and exists (
    select 1 from public.category c, jsonb_array_elements(c.fields) f
    where c.id = r.category and c.community_id = r.community_id
      and f->>'type' = 'contacts' and f->>'key' in (select key from bc_legacy)
  );
select set_config('jpc.writes_site_state', '', true);

-- ── The pages ────────────────────────────────────────────────────────────────

-- The boxes: the first holding any of the six becomes "Bikur cholim help",
-- the others lose them (and go when nothing is left). The Shabbos card
-- stays after the same boxes it followed.
do $$
declare
  c record;
  box jsonb;
  kept jsonb;
  boxes jsonb;
  fields jsonb;
  had boolean;
  folded boolean;
  i int;
  after_old int;
  after_new int;
  parts jsonb;
begin
  for c in
    select community_id, id, listing_parts from public.category
    where jsonb_typeof(listing_parts->'boxes') = 'array'
      and exists (
        select 1 from jsonb_array_elements(listing_parts->'boxes') b, jsonb_array_elements_text(b->'fields') k
        where k in (select key from bc_legacy)
      )
  loop
    boxes := '[]'::jsonb;
    folded := false;
    i := 0;
    after_old := (c.listing_parts->'shabbos'->>'after')::int;
    after_new := null;
    for box in select value from jsonb_array_elements(c.listing_parts->'boxes') loop
      if after_old is not null and i = after_old then after_new := jsonb_array_length(boxes); end if;
      i := i + 1;
      select coalesce(jsonb_agg(k), '[]'::jsonb) into kept
      from jsonb_array_elements(box->'fields') k
      where k #>> '{}' not in (select key from bc_legacy);
      had := jsonb_array_length(kept) < jsonb_array_length(box->'fields');
      if had and not folded then
        boxes := boxes || jsonb_build_array(jsonb_build_object('title', 'Bikur cholim help', 'fields', '["bikur_cholim"]'::jsonb || kept));
        folded := true;
      elsif jsonb_array_length(kept) > 0 then
        boxes := boxes || jsonb_build_array(box || jsonb_build_object('fields', kept));
      end if;
    end loop;
    if after_old is not null and after_new is null then after_new := jsonb_array_length(boxes); end if;
    parts := jsonb_set(c.listing_parts, '{boxes}', boxes);
    if after_new is not null then parts := jsonb_set(parts, '{shabbos,after}', to_jsonb(after_new)); end if;
    update public.category set listing_parts = parts where community_id = c.community_id and id = c.id;
  end loop;
end $$;

-- The fields: one "Bikur cholim help" where the first of the six was.
update public.category c
set fields = (
  select jsonb_agg(
    case when t.n = first.n and not has_one.yes
      then '{"key":"bikur_cholim","label":"Bikur cholim help","type":"contacts","holds":"bikurCholim","entryFrom":true}'::jsonb
      else t.f
    end order by t.n)
  from jsonb_array_elements(c.fields) with ordinality t(f, n),
       lateral (
         select min(n2) as n from jsonb_array_elements(c.fields) with ordinality u(f2, n2)
         where f2->>'type' = 'contacts' and f2->>'key' in (select key from bc_legacy)
       ) first,
       lateral (
         select exists (select 1 from jsonb_array_elements(c.fields) g where g->>'key' = 'bikur_cholim') as yes
       ) has_one
  where not (t.f->>'type' = 'contacts' and t.f->>'key' in (select key from bc_legacy) and (t.n <> first.n or has_one.yes))
)
where exists (
  select 1 from jsonb_array_elements(c.fields) f
  where f->>'type' = 'contacts' and f->>'key' in (select key from bc_legacy)
);

insert into public.migration_ran (name) values ('20240101000131_one_bikur_cholim_field') on conflict (name) do nothing;

commit;
