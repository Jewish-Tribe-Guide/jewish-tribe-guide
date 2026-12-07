-- A read-only role for the scripts on the owner's computer that read the
-- live database (sync-dev-from-prod, backup, the dry runs and reports).
-- Until now they used the service key, which can also write and delete
-- anything; a laptop holding it was the site's biggest single exposure.
--
-- The key is a JWT whose `role` claim is site_reader, signed with the
-- project's JWT secret (scripts/mint-read-key.mjs). PostgREST switches to
-- that role for each request, so the key can read every table, row-level
-- security included (bypassrls), and write nothing: the role has SELECT
-- and no other privilege.
--
-- nologin: it can't open a database connection of its own; only the API's
-- authenticator can switch to it.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'site_reader') then
    create role site_reader nologin noinherit bypassrls;
  end if;
end $$;

grant site_reader to authenticator;

grant usage on schema public to site_reader;
grant select on all tables in schema public to site_reader;
alter default privileges in schema public grant select on tables to site_reader;

-- Stored files (backup.mjs lists buckets and downloads every file). The
-- storage service switches to the key's role the same way, so it needs
-- to be allowed to, and the role needs to read the two tables. Hosted
-- projects own these tables under a separate admin, so a refusal here is
-- reported rather than failing the migration: the tables above still
-- work, and the backup says when it can't list files.
do $$
begin
  if to_regclass('storage.objects') is not null then
    begin
      grant usage on schema storage to site_reader;
      grant select on storage.buckets, storage.objects to site_reader;
      if exists (select 1 from pg_roles where rolname = 'supabase_storage_admin') then
        grant site_reader to supabase_storage_admin;
      end if;
    exception when insufficient_privilege then
      raise notice 'site_reader: no access to storage granted (%)', sqlerrm;
    end;
  end if;
end $$;

-- PostgREST reads its roles once; tell it to look again.
notify pgrst, 'reload schema';

insert into public.migration_ran (name) values ('20240101000134_site_reader_role') on conflict (name) do nothing;
