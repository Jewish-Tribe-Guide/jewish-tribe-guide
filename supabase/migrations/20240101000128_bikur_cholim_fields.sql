-- ─────────────────────────────────────────────────────────────────────────────
-- A hospital page's bikur cholim sections say so (Dec 1 2026, tracker 111:
-- fields drive behaviour, a category is only a list of fields).
--
-- Refuah's watch, the volunteer form's hospitals and the hours job's skip
-- now follow a page's bikur cholim fields (`holds: "bikurCholim"` on a
-- Contacts field), not the pages whose kind is Hospitals. This marks the
-- six sections the hospital pages already have, so a page keeps them if an
-- admin renames one.
--
-- Run in the Supabase SQL editor, dev then live, any time: until it runs
-- the code knows these fields by their keys, so the order doesn't matter.
-- Safe to run twice. Only `category.fields` changes.
-- ─────────────────────────────────────────────────────────────────────────────

update public.category c
set fields = (
  select jsonb_agg(
    case when f->>'type' = 'contacts' and f->>'holds' is null
          and f->>'key' in ('liaisons', 'pantry', 'food_packages', 'accommodations', 'transportation', 'miscellaneous')
      then f || '{"holds":"bikurCholim"}'::jsonb
      else f
    end order by n)
  from jsonb_array_elements(c.fields) with ordinality t(f, n)
)
where exists (
  select 1 from jsonb_array_elements(c.fields) f
  where f->>'type' = 'contacts' and f->>'holds' is null
    and f->>'key' in ('liaisons', 'pantry', 'food_packages', 'accommodations', 'transportation', 'miscellaneous')
);

insert into public.migration_ran (name) values ('20240101000128_bikur_cholim_fields') on conflict (name) do nothing;
