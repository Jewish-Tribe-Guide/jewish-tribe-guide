import { describe, expect, it } from 'vitest'
import { SHABBOS_REREAD_CRON } from './shabbosReread'
import { EMAIL_RETRY_CRON } from './unreadEmail'
import { checkLinksOutcome, jobAlert, jobHealth, LATE_AFTER_MS, lookAgainOutcome, needsLook, NIGHTLY_JOBS, nextRunAt, nightlyEmailOutcome, readMenusOutcome, syncHoursOutcome, walkRoutesOutcome, watchesOutcome, type JobRun } from './jobRuns'

const NOW = Date.parse('2026-10-24T12:00:00Z')
const ago = (ms: number) => new Date(NOW - ms).toISOString()
const MIN = 60_000

function run(over: Partial<JobRun>): JobRun {
  return { id: 'r', job: 'watches', startedAt: ago(4 * 3_600_000), finishedAt: ago(4 * 3_600_000 - MIN), ok: true, summary: 'Checked 107 of 107 watches', warning: null, error: null, ...over }
}

const job = { limitSeconds: 300 }

describe('jobHealth: how a nightly job’s last run went', () => {
  it('a run that finished and worked', () => {
    expect(jobHealth(job, [run({})], NOW)).toEqual({ state: 'ok' })
  })

  it('no run yet', () => {
    expect(jobHealth(job, [], NOW)).toEqual({ state: 'never' })
  })

  // Oct 24: the watches run was stopped by the platform, so it never saved
  // its finish. That must show, not read as a quiet night.
  it('a run never finished, well past its time limit, was cut off', () => {
    const started = run({ startedAt: ago(10 * MIN), finishedAt: null, ok: null })
    expect(jobHealth(job, [started], NOW)).toEqual({ state: 'cut off' })
    expect(needsLook(jobHealth(job, [started], NOW))).toBe(true)
  })

  it('a run inside its time limit is still running', () => {
    expect(jobHealth(job, [run({ startedAt: ago(2 * MIN), finishedAt: null, ok: null })], NOW)).toEqual({ state: 'running' })
  })

  it('a run that ended with an error failed, with the error', () => {
    expect(jobHealth(job, [run({ ok: false, error: 'Google answered 403' })], NOW)).toEqual({ state: 'failed', error: 'Google answered 403' })
  })

  it('a run that worked but didn’t get to everything needs a look', () => {
    const h = jobHealth(job, [run({ warning: 'Ran out of time: 27 left for the next night' })], NOW)
    expect(h).toEqual({ state: 'warning', warning: 'Ran out of time: 27 left for the next night' })
    expect(needsLook(h)).toBe(true)
  })

  // A missed night means the schedule itself stopped, whatever the run
  // before it did.
  it('no run for more than a day and a few hours: it didn’t run', () => {
    const old = run({ startedAt: ago(LATE_AFTER_MS + MIN), finishedAt: ago(LATE_AFTER_MS) })
    expect(jobHealth(job, [old], NOW)).toEqual({ state: 'late', since: old.startedAt })
  })

  it('a run started late in its hour the night before is not late', () => {
    expect(jobHealth(job, [run({ startedAt: ago(25 * 3_600_000) })], NOW)).toEqual({ state: 'ok' })
  })

  // The link check runs once a week: six days without a run is a quiet
  // week, not a broken job.
  it('a weekly job is late only after a week and a few hours', () => {
    const weekly = NIGHTLY_JOBS.find((j) => j.id === 'check-links')!
    const DAY = 86_400_000
    expect(jobHealth(weekly, [run({ startedAt: ago(6 * DAY) })], NOW)).toEqual({ state: 'ok' })
    expect(jobHealth(weekly, [run({ startedAt: ago(7 * DAY + 3_600_000) })], NOW)).toEqual({ state: 'ok' })
    expect(jobHealth(weekly, [run({ startedAt: ago(8 * DAY) })], NOW)).toMatchObject({ state: 'late' })
    expect(jobHealth(job, [run({ startedAt: ago(2 * DAY) })], NOW)).toMatchObject({ state: 'late' })
  })

  it('only the latest run counts', () => {
    expect(jobHealth(job, [run({}), run({ ok: false, error: 'x' })], NOW)).toEqual({ state: 'ok' })
  })
})

describe('each job’s run, in a line', () => {
  it('watches: how many of how many, and what ran out of time', () => {
    expect(watchesOutcome({ active: 107, ran: 107, notWorking: 0, left: 0 })).toEqual({ ok: true, summary: 'Checked 107 of 107 watches', warning: null, kinds: null })
    expect(watchesOutcome({ active: 107, ran: 80, notWorking: 2, left: 27 })).toEqual({
      ok: true,
      summary: 'Checked 80 of 107 watches · 2 not working',
      warning: 'Ran out of time: 27 left for the next night',
      kinds: null,
    })
    // Oct 26: what the night's reads ran out for isn't checked.
    expect(watchesOutcome({ active: 108, ran: 99, notWorking: 0, left: 2, skipped: 9 })).toMatchObject({
      summary: 'Checked 99 of 108 watches',
      warning: 'Ran out of time: 2 left for the next night · Ran out of reads: 9 not read, for the next night',
    })
    expect(watchesOutcome({ active: 1, ran: 1, notWorking: 0, left: 0, kinds: { philly: { eruvs: { of: 1, read: 1 } } } }).kinds).toEqual({ philly: { eruvs: { of: 1, read: 1 } } })
  })

  it('watches: a step that failed is a warning', () => {
    expect(watchesOutcome({ active: 3, ran: 3, notWorking: 0, left: 0, failedSteps: ['menu links', 'Refuah'] })).toMatchObject({ ok: true, warning: 'Didn’t work: menu links, Refuah' })
  })

  it('Google hours: what it asked, and what it couldn’t', () => {
    expect(syncHoursOutcome({ ok: true, total: 140, refreshed: 20, synced: 138, failed: 2, flaggedClosed: 1, statusChanged: 1 })).toEqual({
      ok: true,
      summary: 'Asked Google about 140 listings · refreshed 20 · 1 listing opened or closed',
      warning: '2 listings couldn’t be asked',
      kinds: null,
    })
    expect(syncHoursOutcome({ ok: false, error: 'db down' })).toMatchObject({ ok: false, error: 'db down' })
  })

  it('menus: read and left, or not set up', () => {
    expect(readMenusOutcome({ menus: [{ community: 'philly', read: 3, left: 20 }] })).toEqual({
      ok: true,
      summary: 'Read 3 menus · 20 left for the next nights',
      kinds: { philly: { menus: { of: 23, read: 3 } } },
    })
    // One it couldn't read is said as that, not as read (Oct 26).
    expect(readMenusOutcome({ menus: [{ community: 'philly', read: 1, failed: 2, left: 4 }] })).toEqual({
      ok: true,
      summary: 'Read 1 menu · 2 couldn’t be read · 4 left for the next nights',
      kinds: { philly: { menus: { of: 7, read: 1 } } },
    })
    // The places whose first read agreed, for Activity (Nov 17).
    expect(readMenusOutcome({ menus: [{ community: 'philly', read: 2, left: 0, validated: ['dated'] }] }).kinds).toEqual({ philly: { menus: { of: 2, read: 2, validated: ['dated'] } } })
    expect(readMenusOutcome({ menus: [] })).toMatchObject({ ok: true, summary: 'No menus left to read' })
    expect(readMenusOutcome({ skipped: 'no OPENAI_API_KEY' })).toMatchObject({ warning: 'Not set up: no OPENAI_API_KEY' })
  })

  it('walks: worked out, nothing new, or not set up', () => {
    const r = (over: object) => ({ listings: 30, asked: 0, walks: 0, failed: 0, leftForTomorrow: 0, ...over })
    expect(walkRoutesOutcome({ ok: true, results: { philly: r({}) } })).toEqual({ ok: true, summary: 'Nothing new to work out', warning: null })
    expect(walkRoutesOutcome({ ok: true, results: { philly: r({ walks: 12, failed: 3, leftForTomorrow: 5 }) } })).toEqual({
      ok: true,
      summary: 'Worked out 12 walks · 5 left for the next night',
      warning: '3 walks couldn’t be worked out',
    })
    expect(walkRoutesOutcome({ ok: true, skipped: 'OPENROUTESERVICE_API_KEY is not set' })).toMatchObject({ warning: 'Not set up: OPENROUTESERVICE_API_KEY is not set' })
  })
})

describe('Look again’s run, in a line', () => {
  it('what it tried, what it found, what waits for the next nights', () => {
    const c = (over = {}) => ({ community: 'philly', tried: 5, found: 1, failed: 0, left: 12, ...over })
    expect(lookAgainOutcome({ communities: [c()] })).toEqual({ ok: true, summary: 'Tried 5 again · found 1 · 12 left for the next nights', warning: null })
    expect(lookAgainOutcome({ communities: [c({ tried: 0, found: 0, left: 0 })] })).toMatchObject({ summary: 'Nothing due', warning: null })
    expect(lookAgainOutcome({ communities: [c({ found: 0, failed: 2, left: 0 })] })).toEqual({ ok: true, summary: 'Tried 5 again', warning: '2 tries stopped with an error' })
    expect(lookAgainOutcome({ skipped: 'migration 092 (look_again) not run' })).toMatchObject({ warning: 'Not set up: migration 092 (look_again) not run' })
  })
})

// The email is how admins hear of everything else, so a send that fails
// is a failed run, not a warning that reads as fine (Nov 20).
describe('the nightly email’s run, in a line', () => {
  it('fails when a community’s email couldn’t be sent', () => {
    const c = (slug: string, sent: boolean, error?: string) => ({ slug, sent, ...(error ? { error } : {}) })
    expect(nightlyEmailOutcome({ communities: [c('philly', true), c('ues', false, 'Resend 500')] } as never)).toEqual({
      ok: false,
      summary: 'Sent to 1 community',
      error: 'ues: couldn’t send',
    })
    expect(nightlyEmailOutcome({ communities: [c('philly', true), c('ues', false)] } as never)).toEqual({ ok: true, summary: 'Sent to 1 community', warning: null })
    expect(nightlyEmailOutcome({ communities: [c('philly', true)], speed: { sent: false, error: 'Sentry answered 401' } } as never)).toEqual({ ok: true, summary: 'Sent to 1 community', warning: 'Speed report: Sentry answered 401' })
  })
})

describe('the link check’s run, in a line', () => {
  it('how many it checked, how many didn’t open, and what each community’s were', () => {
    expect(checkLinksOutcome([{ community: 'philly', links: 92, checked: 92, dontOpen: 1, left: 0 }])).toEqual({
      ok: true,
      summary: 'Checked 92 links · 1 didn’t open',
      warning: null,
      kinds: { philly: { links: { of: 92, read: 91 } } },
    })
  })

  it('out of time, what was left', () => {
    expect(checkLinksOutcome([{ community: 'philly', links: 92, checked: 80, dontOpen: 0, left: 12 }])).toMatchObject({ summary: 'Checked 80 links', warning: 'Ran out of time: 12 left for next week' })
    expect(checkLinksOutcome([])).toMatchObject({ summary: 'No links to check', warning: null })
  })

  // Nov 19: the same run clears uploaded files nothing uses (storedFiles.ts).
  it('the files it cleared, and a clear that failed as a warning', () => {
    const run = [{ community: 'philly', links: 92, checked: 92, dontOpen: 0, left: 0 }]
    expect(checkLinksOutcome(run, { cleared: 3, bytes: 2_400_000 })).toMatchObject({ summary: 'Checked 92 links · cleared 3 unused files (2.4 MB)', warning: null })
    expect(checkLinksOutcome(run, { cleared: 0, bytes: 0 })).toMatchObject({ summary: 'Checked 92 links', warning: null })
    expect(checkLinksOutcome([{ ...run[0], checked: 80, left: 12 }], { error: 'Couldn’t read submission: timeout' })).toMatchObject({
      warning: 'Ran out of time: 12 left for next week · Couldn’t clear unused files: Couldn’t read submission: timeout',
    })
  })
})

describe('jobAlert: emailing once when a job breaks, once when it works again', () => {
  const JOB = { id: 'watches' as const, name: 'Watches' }
  const night = (n: number, over: Partial<JobRun> = {}) =>
    run({ id: `n${n}`, startedAt: `2026-10-${String(24 - n).padStart(2, '0')}T07:47:00.000Z`, finishedAt: `2026-10-${String(24 - n).padStart(2, '0')}T07:49:00.000Z`, ...over })
  const fine = night
  const failed = (n: number) => night(n, { ok: false, error: 'Google answered 403' })
  const cutOff = (n: number) => night(n, { finishedAt: null, ok: null, summary: null })

  it('nothing while it keeps working', () => {
    expect(jobAlert(JOB, [fine(0), fine(1), fine(2)])).toBeNull()
  })

  it('the night it breaks, with why', () => {
    expect(jobAlert(JOB, [failed(0), fine(1)])).toEqual({ job: 'watches', name: 'Watches', broke: true, lines: ['Oct 24: Google answered 403'] })
  })

  it('a job’s first run breaking', () => {
    expect(jobAlert(JOB, [failed(0)])).toMatchObject({ broke: true })
  })

  it('nothing on the nights it stays broken', () => {
    expect(jobAlert(JOB, [failed(0), failed(1), fine(2)])).toBeNull()
  })

  it('the night it works again', () => {
    expect(jobAlert(JOB, [fine(0), failed(1)])).toEqual({ job: 'watches', name: 'Watches', broke: false, lines: ['Oct 24: working again (Checked 107 of 107 watches)'] })
  })

  it('a run that ran out of time is a break too', () => {
    expect(jobAlert(JOB, [night(0, { warning: 'Ran out of time: 27 left for the next night' }), fine(1)])).toMatchObject({ broke: true, lines: ['Oct 24: Ran out of time: 27 left for the next night'] })
  })

  // A run cut off can't send anything: the next one tells of it.
  it('the next run tells of a run cut off, and that it works again', () => {
    expect(jobAlert(JOB, [fine(0), cutOff(1), fine(2)])).toEqual({
      job: 'watches',
      name: 'Watches',
      broke: false,
      lines: ['Oct 23: stopped before it finished', 'Oct 24: working again (Checked 107 of 107 watches)'],
    })
  })

  it('a run cut off, then one that failed: one email, still broken', () => {
    expect(jobAlert(JOB, [failed(0), cutOff(1), fine(2)])).toEqual({ job: 'watches', name: 'Watches', broke: true, lines: ['Oct 23: stopped before it finished'] })
  })

  it('cut off night after night: told once', () => {
    expect(jobAlert(JOB, [night(0, { warning: 'x' }), cutOff(1), cutOff(2)])).toBeNull()
  })
})

// The user, Oct 27: the Links job said "once a week", not when. Its
// first run comes from its schedule, which must be vercel.json's.
describe('nextRunAt: when a job runs next, from its schedule', () => {
  it('each job’s schedule is the one vercel.json runs it on', async () => {
    const { crons } = (await import('../../vercel.json')).default as { crons: { path: string; schedule: string }[] }
    // Friday afternoon's hourly Shabbos re-read isn't a nightly job (shabbosReread.ts).
    // Nor is the hourly retry of emails not read (unreadEmail.ts).
    const others = { '/api/cron/shabbos-times': SHABBOS_REREAD_CRON, '/api/cron/retry-emails': EMAIL_RETRY_CRON }
    expect({ ...Object.fromEntries(NIGHTLY_JOBS.map((j) => [`/api/cron/${j.id}`, j.cron])), ...others }).toEqual(Object.fromEntries(crons.map((c) => [c.path, c.schedule])))
  })

  it('the next Sunday 9:00 UTC for the link check, today’s when it hasn’t come yet', () => {
    const links = NIGHTLY_JOBS.find((j) => j.id === 'check-links')!
    expect(new Date(nextRunAt(links, Date.parse('2026-10-25T14:00:00Z'))).toISOString()).toBe('2026-11-01T09:00:00.000Z')
    expect(new Date(nextRunAt(links, Date.parse('2026-11-01T08:59:00Z'))).toISOString()).toBe('2026-11-01T09:00:00.000Z')
    expect(new Date(nextRunAt(links, Date.parse('2026-11-01T09:00:00Z'))).toISOString()).toBe('2026-11-08T09:00:00.000Z')
    const menus = NIGHTLY_JOBS.find((j) => j.id === 'read-menus')!
    expect(new Date(nextRunAt(menus, Date.parse('2026-10-27T08:00:00Z'))).toISOString()).toBe('2026-10-28T07:30:00.000Z')
  })
})
