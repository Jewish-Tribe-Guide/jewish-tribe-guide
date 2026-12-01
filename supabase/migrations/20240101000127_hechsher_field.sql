-- ─────────────────────────────────────────────────────────────────────────────
-- Kosher Certification says it holds a hechsher (Dec 1 2026, tracker 111:
-- fields drive behaviour, a category is only a list of fields).
--
-- The kosher watch now checks the places on any page with a Hechsher field
-- (`holds: "hechsher"` on a Choice field), not the pages whose kind is Food.
-- The ready-made Kosher Certification field carries the mark from now on;
-- this adds it to the copies pages already have, so a page keeps it if an
-- admin renames the field.
--
-- Run in the Supabase SQL editor, dev then live, any time: until it runs
-- the code knows the field by its key (`kosherCert`), so the order doesn't
-- matter. Safe to run twice. Only `category.fields` changes.
-- ─────────────────────────────────────────────────────────────────────────────

update public.category c
set fields = (
  select jsonb_agg(
    case when f->>'key' = 'kosherCert' and f->>'type' = 'select'
      then f || '{"holds":"hechsher"}'::jsonb
      else f
    end order by n)
  from jsonb_array_elements(c.fields) with ordinality t(f, n)
)
where exists (
  select 1 from jsonb_array_elements(c.fields) f
  where f->>'key' = 'kosherCert' and f->>'type' = 'select' and f->>'holds' is null
);

insert into public.migration_ran (name) values ('20240101000127_hechsher_field') on conflict (name) do nothing;
