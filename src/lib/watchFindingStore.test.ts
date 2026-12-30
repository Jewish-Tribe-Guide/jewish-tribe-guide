import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FINDING_SOURCES } from './watchFindings'

// Nov 23: a job with several watches (kosher: a watch for each list) read
// each watch's findings on its own, twice, which Sentry flagged as an N+1
// on the Watches page. Now one read of the waiting and one of the decided,
// however many watches the job has, the findings still in watch order.

type Call = { table: string; filters: unknown[][] }
const db = vi.hoisted(() => ({ calls: [] as Call[], rows: [] as Record<string, unknown>[] }))
vi.mock('./supabase/admin', () => ({
  getAdminClient: () => ({
    from: (table: string) => {
      const call: Call = { table, filters: [] }
      db.calls.push(call)
      const rows = () => (table === 'submission' ? db.rows.filter((r) => call.filters.every(([op, col, v]) => {
        if (op === 'eq' && col === 'status') return r.status === v
        if (op === 'neq' && col === 'status') return r.status !== v
        if (op === 'in' && col === 'submitted_by->>name') return (v as string[]).includes((r.submitted_by as { name: string }).name)
        if (op === 'or') return String(col).includes(`"${(r.submitted_by as { name: string }).name}"`) || / list \(automated\)$/.test((r.submitted_by as { name: string }).name)
        return true
      })) : [])
      const q: Record<string, unknown> = {}
      for (const op of ['select', 'order', 'range']) q[op] = () => q
      for (const op of ['eq', 'neq', 'in']) q[op] = (col: string, v: unknown) => (call.filters.push([op, col, v]), q)
      // The names filter: every watch with findings, and every list's.
      q.or = (filter: string) => (call.filters.push(['or', filter]), q)
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok)
      return q
    },
  }),
}))

const { jobFindings } = await import('./watchFindingStore')

// Three lists' watches, signed as every list's is (placeListWatch.ts).
const names = ['IKC list (automated)', 'Keystone-K list (automated)', 'Made-up Vaad list (automated)']
const row = (id: string, name: string, status = 'pending') => ({
  id, status, target_id: null, reviewed_at: null, operation: 'create', submitted_by: { name },
  payload: { name: id, category: 'restaurant' }, created_at: `2026-11-0${id.slice(1)}T00:00:00Z`,
})

beforeEach(() => {
  db.calls.length = 0
  // Newest first by date, and the second watch's before the first's.
  db.rows = [row('s1', names[1]), row('s2', names[0]), row('s3', names[2]), row('s4', names[0], 'approved')]
})

describe('jobFindings', () => {
  it('reads all of a job’s watches at once: one read waiting, one decided', async () => {
    expect(names.length).toBeGreaterThan(1)
    await jobFindings('philly', 'kosher', [])
    expect(db.calls.filter((c) => c.table === 'submission')).toHaveLength(2)
  })

  // Dec 30: any list's card is the kosher job's, not three names'.
  it('still lists them a watch at a time, a list after another by name', async () => {
    const { findings } = await jobFindings('philly', 'kosher', [])
    expect(findings.map((f) => f.id)).toEqual(['s2', 's1', 's3'])
  })

  // Dec 2, Sentry's N+1 on /api/admin/watches/jobs: each job asked for its
  // own watches' findings, so the combined read sent near-identical
  // reads, one pair a job. Every job now asks the same thing, which
  // shareReads makes once, and keeps its own.
  it('asks the same of the database whichever job it is, and keeps its own', async () => {
    const asked = async (job: keyof typeof FINDING_SOURCES) => {
      db.calls.length = 0
      const { findings } = await jobFindings('philly', job, [])
      return { filters: db.calls.filter((c) => c.table === 'submission').map((c) => c.filters), findings }
    }
    const kosher = await asked('kosher')
    for (const job of Object.keys(FINDING_SOURCES) as (keyof typeof FINDING_SOURCES)[]) {
      expect((await asked(job)).filters, job).toEqual(kosher.filters)
    }
    db.rows.push(row('s5', FINDING_SOURCES.hospitals[0]))
    expect((await asked('kosher')).findings.map((f) => f.id)).toEqual(['s2', 's1', 's3'])
    expect((await asked('hospitals')).findings.map((f) => f.id)).toEqual(['s5'])
  })
})
