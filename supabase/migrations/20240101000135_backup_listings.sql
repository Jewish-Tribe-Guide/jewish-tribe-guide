-- What the read-only key (migration 134) could not reach on the live
-- project, found Dec 7 when backup.mjs first ran with it:
--
--   * the list of tables. backup.mjs read it from PostgREST's description
--     of itself (GET /rest/v1/), which hosted Supabase serves to the
--     service key only.
--   * the list of stored files. 134's grant on the storage tables was
--     refused there (they belong to Supabase's storage admin, and the
--     migration's role may use them but not pass them on), so the storage
--     service turns the read key away.
--
-- These two functions hand over just those lists, to the read key and the
-- service key and no one else. Each returns names, never a row's content
-- or a file's bytes: backup.mjs reads the rows with the read key's own
-- SELECT, and downloads each file of a public bucket by its public address.

create or replace function public.backup_tables()
returns table (name text, keys text[])
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.relname::text,
    coalesce(
      (select array_agg(a.attname::text order by k.ord)
         from pg_catalog.pg_index i
         cross join lateral unnest(i.indkey::int2[]) with ordinality as k(attnum, ord)
         join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum
        where i.indrelid = c.oid and i.indisprimary),
      '{}'
    )
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
  order by 1
$$;

-- Ordered so backup.mjs can page through it. A project run without
-- Storage (the test databases) has no files to list.
create or replace function public.backup_files()
returns table (bucket text, name text, public boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if to_regclass('storage.objects') is null then
    return;
  end if;
  return query execute
    'select o.bucket_id::text, o.name::text, coalesce(b.public, false)
       from storage.objects o
       join storage.buckets b on b.id = o.bucket_id
      where o.name is not null
      order by 1, 2';
end
$$;

-- Supabase's defaults give every new function in public to anon and
-- authenticated; these are for the backup keys only.
revoke all on function public.backup_tables(), public.backup_files() from public, anon, authenticated;
grant execute on function public.backup_tables(), public.backup_files() to site_reader, service_role;

notify pgrst, 'reload schema';

insert into public.migration_ran (name) values ('20240101000135_backup_listings') on conflict (name) do nothing;
