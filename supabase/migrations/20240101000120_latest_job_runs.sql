-- ─────────────────────────────────────────────────────────────────────────────
-- Each job's latest runs in one query (Nov 29 2026, src/lib/jobRunStore.ts).
--
-- The admin Watches tab shows the last 14 runs of each of seven jobs, and
-- the nightly email reads the last three of each. "The latest N of each"
-- isn't one PostgREST query, so both read the runs a query a job: seven
-- reads per load, which Sentry flags as an N+1 (JAVASCRIPT-NEXTJS-12 and
-- -13, both GET /api/admin/watches/jobs).
--
--   latest_job_runs(p_jobs, p_per_job, p_community)
--     each of p_jobs' latest p_per_job runs, newest first; with
--     p_community, that community's runs and the whole site's (community_id
--     null), never another community's.
--
-- Each job is its own index read (job_run_job_community_started, from
-- migration 101), as before, but in one round trip.
--
-- Needs migrations 086, 087 and 101. Run in the Supabase SQL editor. The
-- site works without it: it reads a query a job, as before.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.latest_job_runs(p_jobs text[], p_per_job integer, p_community text default null)
returns setof public.job_run
language sql
stable
set search_path = public
as $$
  select r.*
  from unnest(p_jobs) as wanted(job)
  cross join lateral (
    select *
    from public.job_run j
    where j.job = wanted.job
      and (p_community is null or j.community_id is null or j.community_id = p_community)
    order by j.started_at desc
    limit p_per_job
  ) r;
$$;

revoke execute on function public.latest_job_runs(text[], integer, text) from public, anon, authenticated;
grant execute on function public.latest_job_runs(text[], integer, text) to service_role;

insert into public.migration_ran (name) values ('20240101000120_latest_job_runs') on conflict (name) do nothing;
