import type { WalkRouteRun } from './walkRouteJob'
import type { LookAgainRun } from './lookAgain'
import type { NightlyEmailRun } from './nightlyEmailRun'

// ── The nightly jobs and how each run went (Oct 24) ─────────────────────────
// Five jobs run on their own every night, and the link check once a week
// (vercel.json). Each run is saved
// in job_run (migration 086, jobRunStore.ts) when it starts and filled in
// when it ends, so the Watches tab can say what each one did, and when one
// failed, was cut off, or didn't run at all. Before this, only the watches
// kept anything, on each watch: the run that stopped after 29 of 107 of
// them on Oct 24 looked like a quiet morning. Pure: the tab reads it too.

export type JobId = 'sync-hours' | 'watches' | 'read-menus' | 'walk-routes' | 'check-links' | 'look-again' | 'nightly-email'

export type NightlyJob = {
  id: JobId
  name: string
  /** How it works, for the tab: a line. */
  about: string
  /** The route's own time limit (maxDuration). A run not finished well
   *  past it was cut off. */
  limitSeconds: number
  /** How many days apart it runs: 1, every night, unless said. */
  everyDays?: number
  /** When it runs, UTC: vercel.json's schedule, kept the same by a test. */
  cron: string
}

/** In the order they run (vercel.json's hours). */
export const NIGHTLY_JOBS: readonly NightlyJob[] = [
  {
    id: 'sync-hours',
    name: 'Google hours',
    about: 'Asks Google whether each listing is still open, and refreshes a seventh of their hours, phones and websites.',
    limitSeconds: 300,
    cron: '0 6 * * *',
  },
  {
    id: 'watches',
    name: 'Watches',
    about: 'Checks every watch below, most important first. What one couldn’t reach goes first the next night.',
    limitSeconds: 300,
    cron: '0 7 * * *',
  },
  {
    id: 'read-menus',
    name: 'Menus',
    about: 'Reads the menus never read yet, up to 20 a night. Once read, each menu’s watch keeps it current.',
    limitSeconds: 300,
    cron: '30 7 * * *',
  },
  {
    id: 'walk-routes',
    name: 'Walks',
    about: 'Works out walking times along the streets. Most are done when a listing is approved; this catches up on the rest.',
    limitSeconds: 60,
    cron: '0 8 * * *',
  },
  {
    id: 'check-links',
    name: 'Links',
    about: 'Opens every link a listing shows that nothing else reads, every Sunday morning, to see it’s still there, and clears away uploaded photos nothing uses.',
    limitSeconds: 300,
    everyDays: 7,
    cron: '0 9 * * 0',
  },
  {
    id: 'look-again',
    name: 'Look again',
    about: 'Tries again what a job couldn’t find, a month after the last try, a few a night: an eruv’s status page, a menu, a place on Google.',
    limitSeconds: 300,
    cron: '0 9 * * *',
  },
  {
    id: 'nightly-email',
    name: 'Nightly email',
    about: 'Emails each community’s admins what the night found, after the last job. None on a night with nothing.',
    limitSeconds: 60,
    cron: '45 9 * * *',
  },
]

/** When a job next runs after `now`, from its schedule ("M H * * D", D a
 *  weekday or *): for one not run yet, so the tab can say when it will. */
export function nextRunAt(job: Pick<NightlyJob, 'cron'>, now: number): number {
  const [minute, hour, , , weekday] = job.cron.split(' ')
  const at = new Date(now)
  at.setUTCHours(Number(hour), Number(minute), 0, 0)
  if (weekday !== '*') at.setUTCDate(at.getUTCDate() + ((Number(weekday) - at.getUTCDay() + 7) % 7))
  if (at.getTime() <= now) at.setUTCDate(at.getUTCDate() + (weekday === '*' ? 1 : 7))
  return at.getTime()
}

/** The kinds of source the tab gives a line each (nightKinds.ts). */
export type NightKindId = 'google' | 'kosher' | 'hospitals' | 'eruvs' | 'times' | 'newsletters' | 'hours' | 'sites' | 'menus' | 'other' | 'links' | 'events'

/** How many of a kind's sources a run had, and how many it read.
 *  `validated`: the listings it found just as their source has them
 *  (validatedDuring.ts), for Activity; `contact`: those whose phone and
 *  email alone were (a page read for more that differed on the rest).
 *  Saved since Nov 17, and only when there are any. */
export type KindCount = { of: number; read: number; validated?: string[]; contact?: string[] }

/** job_run.kinds (migration 087): per community, per kind. */
export type RunKinds = Record<string, Partial<Record<NightKindId, KindCount>>>

/** What a run ends with. `warning`: it worked, but didn't get to
 *  everything, or wasn't set up. `kinds`: what it read of each kind. */
export type JobOutcome = { ok: boolean; summary: string; warning?: string | null; error?: string | null; kinds?: RunKinds | null }

export type JobRun = {
  id: string
  job: JobId
  startedAt: string
  finishedAt: string | null
  ok: boolean | null
  summary: string | null
  warning: string | null
  error: string | null
  /** Saved since migration 087; null before it, and on older runs. */
  kinds?: RunKinds | null
}

/** A daily job is late once a day and a few hours have gone by: Vercel
 *  starts a cron any time within its hour. */
export const LATE_AFTER_MS = 30 * 3_600_000

/** Late after its days apart, and the same few hours. */
export const lateAfterMs = (job: Pick<NightlyJob, 'everyDays'>) => LATE_AFTER_MS + ((job.everyDays ?? 1) - 1) * 86_400_000

export type JobHealth =
  | { state: 'never' }
  | { state: 'running' }
  | { state: 'late'; since: string }
  | { state: 'cut off' }
  | { state: 'failed'; error: string }
  | { state: 'warning'; warning: string }
  | { state: 'ok' }

/** The latest run first. A missed night outranks how the run before it
 *  went: the job itself has stopped. */
export function jobHealth(job: Pick<NightlyJob, 'limitSeconds' | 'everyDays'>, runs: readonly JobRun[], now: number): JobHealth {
  const last = runs[0]
  if (!last) return { state: 'never' }
  const started = Date.parse(last.startedAt)
  if (now - started > lateAfterMs(job)) return { state: 'late', since: last.startedAt }
  if (!last.finishedAt) return now - started > (job.limitSeconds + 60) * 1000 ? { state: 'cut off' } : { state: 'running' }
  if (last.ok === false) return { state: 'failed', error: last.error || 'It stopped with an error.' }
  if (last.warning) return { state: 'warning', warning: last.warning }
  return { state: 'ok' }
}

export const needsLook = (h: JobHealth) => h.state === 'late' || h.state === 'cut off' || h.state === 'failed' || h.state === 'warning'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const sum = <T,>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)

// ── Each job's run, in a line ───────────────────────────────────────────────

export type SyncHoursRun =
  | { ok: true; total: number; refreshed: number; synced: number; failed: number; flaggedClosed: number; statusChanged: number; kinds?: RunKinds }
  | { ok: false; error: string }

export function syncHoursOutcome(run: SyncHoursRun): JobOutcome {
  if (!run.ok) return { ok: false, summary: 'Couldn’t read the listings', error: run.error }
  const parts = [`Asked Google about ${plural(run.total, 'listing')}`, `refreshed ${run.refreshed}`]
  if (run.statusChanged) parts.push(`${plural(run.statusChanged, 'listing')} opened or closed`)
  return { ok: true, summary: parts.join(' · '), warning: run.failed ? `${plural(run.failed, 'listing')} couldn’t be asked` : null, kinds: run.kinds ?? null }
}

/** `ran`: checked, not counting `skipped`, those the night's AI reads ran
 *  out for (watches.ts). */
/** `failedSteps`: the run's own steps that failed (giving the menus and
 *  hospitals their watches, the eruv lines…), which went only to the log
 *  before Nov 18. */
export type WatchesRun = { active: number; ran: number; notWorking: number; left: number; skipped?: number; kinds?: RunKinds; failedSteps?: string[] }

export function watchesOutcome(run: WatchesRun): JobOutcome {
  const parts = [`Checked ${run.ran} of ${plural(run.active, 'watch', 'watches')}`]
  if (run.notWorking) parts.push(`${run.notWorking} not working`)
  const warnings = [
    run.failedSteps?.length && `Didn’t work: ${run.failedSteps.join(', ')}`,
    run.left && `Ran out of time: ${run.left} left for the next night`,
    run.skipped && `Ran out of reads: ${run.skipped} not read, for the next night`,
  ].filter(Boolean)
  return { ok: true, summary: parts.join(' · '), warning: warnings.length ? warnings.join(' · ') : null, kinds: run.kinds ?? null }
}

/** readUnreadMenus's, per community. */
export type MenuReadRun = readonly { community: string; read: number; failed?: number; left: number; validated?: readonly string[] }[]

/** `kinds`: per community, of the menus never read, how many it read
 *  (the Watches tab's Menus line), and the places whose first read agreed
 *  with their listing (Activity, validatedNights.ts). */
export function readMenusOutcome(run: { skipped: string } | { menus: MenuReadRun }): JobOutcome {
  if ('skipped' in run) return { ok: true, summary: 'Nothing read', warning: `Not set up: ${run.skipped}` }
  const read = sum(run.menus, (m) => m.read)
  const failed = sum(run.menus, (m) => m.failed ?? 0)
  const left = sum(run.menus, (m) => m.left)
  const kinds: RunKinds = Object.fromEntries(
    run.menus.map((m) => [m.community, { menus: { of: m.read + (m.failed ?? 0) + m.left, read: m.read, ...(m.validated?.length ? { validated: [...m.validated] } : {}) } }]),
  )
  if (!read && !failed && !left) return { ok: true, summary: 'No menus left to read', kinds }
  return { ok: true, summary: [`Read ${plural(read, 'menu')}`, failed && `${failed} couldn’t be read`, left && `${left} left for the next nights`].filter(Boolean).join(' · '), kinds }
}

export function walkRoutesOutcome(run: WalkRouteRun): JobOutcome {
  if ('skipped' in run) return { ok: true, summary: 'Nothing worked out', warning: `Not set up: ${run.skipped}` }
  const results = Object.values(run.results)
  const walks = sum(results, (r) => r.walks)
  const failed = sum(results, (r) => r.failed)
  const left = sum(results, (r) => r.leftForTomorrow)
  const parts = [walks ? `Worked out ${plural(walks, 'walk')}` : 'Nothing new to work out']
  if (left) parts.push(`${left} left for the next night`)
  return { ok: true, summary: parts.join(' · '), warning: failed ? `${plural(failed, 'walk')} couldn’t be worked out` : null }
}

/** checkAllLinks's, per community (linkCheckRun.ts). */
export type CheckLinksRun = readonly { community: string; links: number; checked: number; dontOpen: number; left: number }[]

/** sweepUnusedFiles's, run first (storedFiles.ts). */
export type FilesSwept = { cleared: number; bytes: number } | { error: string }

function megabytes(bytes: number): string {
  const mb = bytes / 1_000_000
  return mb >= 10 ? `${Math.round(mb)} MB` : `${Math.max(0.1, Math.round(mb * 10) / 10)} MB`
}

export function checkLinksOutcome(run: CheckLinksRun, files?: FilesSwept): JobOutcome {
  const checked = sum(run, (r) => r.checked)
  const dontOpen = sum(run, (r) => r.dontOpen)
  const left = sum(run, (r) => r.left)
  const kinds: RunKinds = Object.fromEntries(run.map((r) => [r.community, { links: { of: r.links, read: r.checked - r.dontOpen } }]))
  const parts = [checked ? `Checked ${plural(checked, 'link')}` : 'No links to check']
  if (dontOpen) parts.push(`${dontOpen} didn’t open`)
  if (files && 'cleared' in files && files.cleared) parts.push(`cleared ${plural(files.cleared, 'unused file')} (${megabytes(files.bytes)})`)
  const warnings = [
    left ? `Ran out of time: ${left} left for next week` : null,
    files && 'error' in files ? `Couldn’t clear unused files: ${files.error}` : null,
  ].filter(Boolean)
  return { ok: true, summary: parts.join(' · '), warning: warnings.length ? warnings.join(' · ') : null, kinds }
}

export function lookAgainOutcome(run: LookAgainRun): JobOutcome {
  if ('skipped' in run) return { ok: true, summary: 'Nothing tried', warning: `Not set up: ${run.skipped}` }
  const tried = sum(run.communities, (r) => r.tried)
  const found = sum(run.communities, (r) => r.found)
  const failed = sum(run.communities, (r) => r.failed)
  const left = sum(run.communities, (r) => r.left)
  const parts = [tried ? `Tried ${tried} again` : 'Nothing due']
  if (found) parts.push(`found ${found}`)
  if (left) parts.push(`${left} left for the next nights`)
  return { ok: true, summary: parts.join(' · '), warning: failed ? `${plural(failed, 'try', 'tries')} stopped with an error` : null }
}

export function nightlyEmailOutcome(run: NightlyEmailRun): JobOutcome {
  const sent = run.communities.filter((c) => c.sent).length
  const failed = run.communities.filter((c) => c.error)
  const summary = sent ? `Sent to ${plural(sent, 'community', 'communities')}` : 'Nothing to send'
  // A send that failed is a failed run, not a warning (Nov 20): the email is
  // how admins hear of everything else, so its own failure must not read
  // as fine.
  if (failed.length) return { ok: false, summary, error: `${failed.map((c) => c.slug).join(', ')}: couldn’t send` }
  // The site owners' weekly speed email (Sundays) is not how admins hear
  // of the night, so its failure warns rather than failing the run.
  return { ok: true, summary, warning: run.speed?.error ? `Speed report: ${run.speed.error}` : null }
}

// ── Telling the admins (Oct 24) ─────────────────────────────────────────────
// A job that stops working is in the next nightly email (Nov 12,
// nightlyEmailRun.ts); before it, one email when a job stopped working
// and one when it worked again. Worked out from the job's last three
// runs. A run cut off is told of once it's past its time limit (or by the
// run after it), and a job that stops running altogether the first night
// it's late (nightlyEmailRun.ts's stoppedJobs, Nov 18).

/** What was wrong with a run, or null. The latest run unfinished is still
 *  going, unless `cutOff`: it's past its time limit, so Vercel stopped it. */
function problemOf(run: JobRun | undefined, latest: boolean, cutOff = false): string | null {
  if (!run) return null
  if (!run.finishedAt) return latest && !cutOff ? null : 'stopped before it finished'
  if (run.ok === false) return run.error || 'stopped with an error'
  return run.warning || null
}

/** `broke`: it isn't working now; otherwise it works again. */
export type JobAlert = { job: JobId; name: string; broke: boolean; lines: string[] }

const runDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })

/** `runs`: the job's latest first. `at`, when given, is the time now: the
 *  latest run unfinished past its time limit was cut off. Without it the
 *  latest is taken as just finished, or still going (live, read-menus on
 *  Oct 27 and watches on Nov 6 were never told of; Nov 18 review). */
export function jobAlert(job: Pick<NightlyJob, 'id' | 'name'> & Partial<Pick<NightlyJob, 'limitSeconds'>>, runs: readonly JobRun[], at?: number): JobAlert | null {
  const [now, before, earlier] = runs
  if (!now) return null
  const lines: string[] = []
  // The run before was cut off, and nobody was told: the one before it was fine.
  if (before && !before.finishedAt && !problemOf(earlier, false)) lines.push(`${runDay(before.startedAt)}: stopped before it finished`)
  const cutOff = at !== undefined && job.limitSeconds !== undefined && at - Date.parse(now.startedAt) > (job.limitSeconds + 60) * 1000
  const problem = problemOf(now, true, cutOff)
  const was = problemOf(before, false)
  if (problem && !was) lines.push(`${runDay(now.startedAt)}: ${problem}`)
  else if (!problem && was) lines.push(`${runDay(now.startedAt)}: working again${now.summary ? ` (${now.summary})` : ''}`)
  // Broken is how it is now: cut off and then fine is working again.
  return lines.length ? { job: job.id, name: job.name, broke: !!problem, lines } : null
}
