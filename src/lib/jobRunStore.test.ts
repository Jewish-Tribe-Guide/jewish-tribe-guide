import { afterEach, describe, expect, it, vi } from 'vitest'
import { noteAiRead } from './aiReadLog'

// The job_run table, faked: what's inserted, updated and pruned, and an
// error to answer with when a test wants one.
type Call = { op: 'insert' | 'update' | 'delete' | 'select'; values?: Record<string, unknown>; filters: [string, string, unknown][]; table?: string }
const db = vi.hoisted(() => ({
  calls: [] as Call[],
  error: null as { message: string } | null,
  rows: [] as Record<string, unknown>[],
  /** An error for one call alone: a column the table hasn't got. */
  errorFor: null as ((call: Call) => { message: string } | null) | null,
  /** latest_job_runs (migration 120): each call's arguments, and what it
   *  answers. Unset, the function isn't there, as before 120 ran, so the
   *  tests above it read a query a job. */
  rpcCalls: [] as { fn: string; args: Record<string, unknown>; options?: Record<string, unknown> }[],
  rpc: null as { data: Record<string, unknown>[] | null; error: { message: string } | null } | null,
}))

const NO_FUNCTION = { message: 'Could not find the function public.latest_job_runs(p_community, p_jobs, p_per_job) in the schema cache' }

function chain(call: Call) {
  const result = () => ({ data: call.op === 'insert' ? { id: 'run-1' } : db.rows, error: db.errorFor?.(call) ?? db.error })
  const c: Record<string, unknown> = {
    select: () => c,
    single: () => Promise.resolve(result()),
    eq: (col: string, v: unknown) => (call.filters.push(['eq', col, v]), c),
    lt: (col: string, v: unknown) => (call.filters.push(['lt', col, v]), c),
    or: (v: string) => (call.filters.push(['or', '', v]), c),
    order: () => c,
    limit: () => Promise.resolve(result()),
    then: (ok: (r: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, bad),
  }
  return c
}

vi.mock('./supabase/admin', () => ({
  getAdminClient: () => ({
    rpc: (fn: string, args: Record<string, unknown>, options?: Record<string, unknown>) => {
      db.rpcCalls.push({ fn, args, options })
      return Promise.resolve(db.rpc ?? { data: null, error: NO_FUNCTION })
    },
    from: (table: string) => ({
      insert: (values: Record<string, unknown> | Record<string, unknown>[]) => {
        const call: Call = Array.isArray(values) ? { op: 'insert', values: { rows: values }, filters: [], table } : { op: 'insert', values, filters: [], table }
        db.calls.push(call)
        return chain(call)
      },
      update: (values: Record<string, unknown>) => {
        const call: Call = { op: 'update', values, filters: [] }
        db.calls.push(call)
        return chain(call)
      },
      delete: () => {
        const call: Call = { op: 'delete', filters: [] }
        db.calls.push(call)
        return chain(call)
      },
      select: (columns: string) => {
        const call: Call = { op: 'select', values: { columns }, filters: [] }
        db.calls.push(call)
        return chain(call)
      },
    }),
  }),
}))

const sent = vi.hoisted(() => [] as unknown[])
vi.mock('./email', () => ({ sendJobAlert: async (alert: unknown) => void sent.push(alert), sendNightlyEmail: async (_slug: string, e: unknown) => void sent.push(e) }))

const reported = vi.hoisted(() => [] as unknown[][])
vi.mock('./serverError', () => ({ reportServerError: (...args: unknown[]) => void reported.push(args) }))

const { recordJobRun, listJobRuns, recentJobRuns } = await import('./jobRunStore')

const START = new Date('2026-10-24T07:47:00.000Z')
const END = new Date('2026-10-24T07:49:00.000Z')
const clock = () => {
  let n = 0
  return () => (n++ === 0 ? START : END)
}

afterEach(() => {
  sent.length = 0
  db.calls.length = 0
  db.error = null
  db.errorFor = null
  db.rows = []
  db.rpcCalls.length = 0
  db.rpc = null
  vi.restoreAllMocks()
})

describe('recordJobRun', () => {
  it('saves the start, then the finish with what the run did', async () => {
    const result = await recordJobRun('watches', async () => ({ ran: 107 }), (r) => ({ ok: true, summary: `Checked ${r.ran}` }), clock())
    expect(result).toEqual({ ran: 107 })
    expect(db.calls[0]).toMatchObject({ op: 'insert', values: { job: 'watches', started_at: START.toISOString() } })
    const finish = db.calls.find((c) => c.op === 'update')!
    expect(finish.values).toEqual({ finished_at: END.toISOString(), ok: true, summary: 'Checked 107', warning: null, error: null })
    expect(finish.filters).toEqual([['eq', 'id', 'run-1']])
  })

  // Oct 25: what it read of each kind, for each kind's line on the Watches tab.
  // Nov 29: each AI read the run makes is kept with it (ai_read, migration
  // 121), so the read caps can be set from what a read costs.
  it('keeps each AI read the run made, with the run', async () => {
    await recordJobRun('watches', async () => {
      noteAiRead({ reader: 'menu', url: 'https://grill.example/menu', model: 'm', ms: 900, ok: true, usage: { prompt_tokens: 2500, completion_tokens: 300 } })
      return null
    }, () => ({ ok: true, summary: 'Checked 1' }), clock(), 'philly')
    const kept = db.calls.find((c) => c.table === 'ai_read')
    expect(kept?.values).toEqual({ rows: [expect.objectContaining({ run_id: 'run-1', job: 'watches', community_id: 'philly', url: 'https://grill.example/menu', input_tokens: 2500, output_tokens: 300 })] })
  })

  it('saves what the run read of each kind of source', async () => {
    const kinds = { philly: { eruvs: { of: 5, read: 1 } } }
    await recordJobRun('watches', async () => null, () => ({ ok: true, summary: 'Checked 1 of 5', kinds }), clock())
    expect(db.calls.find((c) => c.op === 'update')!.values).toMatchObject({ ok: true, kinds })
  })

  it('without migration 087, saves the rest of the run', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    db.errorFor = (c) => (c.op === 'update' && c.values && 'kinds' in c.values ? { message: 'Could not find the \'kinds\' column of \'job_run\' in the schema cache' } : null)
    await recordJobRun('watches', async () => null, () => ({ ok: true, summary: 'Checked 1 of 5', kinds: { philly: {} } }), clock())
    const updates = db.calls.filter((c) => c.op === 'update')
    expect(updates).toHaveLength(2)
    expect(updates[1].values).toEqual({ finished_at: END.toISOString(), ok: true, summary: 'Checked 1 of 5', warning: null, error: null })
    expect(logged).not.toHaveBeenCalled()
  })

  it('keeps 60 days of the job’s runs', async () => {
    await recordJobRun('walk-routes', async () => null, () => ({ ok: true, summary: '' }), clock())
    const prune = db.calls.find((c) => c.op === 'delete')!
    expect(prune.filters).toEqual([
      ['eq', 'job', 'walk-routes'],
      ['lt', 'started_at', '2026-08-25T07:47:00.000Z'],
    ])
  })

  it('a job that throws is saved as failed, and the error passed on', async () => {
    await expect(recordJobRun('sync-hours', async () => Promise.reject(new Error('Google answered 403')), () => ({ ok: true, summary: '' }), clock())).rejects.toThrow('Google answered 403')
    expect(db.calls.find((c) => c.op === 'update')!.values).toMatchObject({ ok: false, error: 'Google answered 403' })
  })

  // The Watches tab and the nightly email were the only places a broken
  // job showed, and the email is a job too (Nov 20, the health sweep).
  it('a job that throws, or says it failed, is reported to Sentry; one that works isn’t', async () => {
    reported.length = 0
    const boom = new Error('Google answered 403')
    await expect(recordJobRun('sync-hours', async () => Promise.reject(boom), () => ({ ok: true, summary: '' }), clock())).rejects.toThrow()
    await recordJobRun('nightly-email', async () => null, () => ({ ok: false, summary: 'Sent to 1 community', error: 'ues: couldn’t send' }), clock())
    await recordJobRun('watches', async () => null, () => ({ ok: true, summary: 'Checked 1', warning: 'one site down' }), clock(), 'philly')
    expect(reported).toEqual([
      ['[job sync-hours] stopped with an error:', boom],
      ['[job nightly-email] failed:', 'ues: couldn’t send'],
    ])
  })

  // Before migration 086, or with the database down: the job runs as
  // before, and its record never makes it look broken.
  it('runs the job when nothing can be saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db.error = { message: 'relation "public.job_run" does not exist' }
    const run = vi.fn(async () => 'done')
    await expect(recordJobRun('read-menus', run, () => ({ ok: true, summary: '' }), clock())).resolves.toBe('done')
    expect(run).toHaveBeenCalledTimes(1)
    expect(db.calls.some((c) => c.op === 'update')).toBe(false)
    expect(console.error).not.toHaveBeenCalled()
  })

  // To Sentry, not only the log (Nov 21, the save survey): a run whose
  // finish isn't saved reads as cut off, and nobody heard why.
  it('a save that fails is reported, not thrown', async () => {
    db.error = { message: 'connection reset' }
    await expect(recordJobRun('watches', async () => 'done', () => ({ ok: true, summary: '' }), clock())).resolves.toBe('done')
    expect(reported).toContainEqual([expect.stringContaining('couldn’t save watches’s start'), 'connection reset'])
  })

  // The job's last runs as the table holds them after this one's finish.
  // Nov 12: one nightly email tells of a job that broke (nightlyEmailRun.ts),
  // not an email of its own at the end of the run.
  it('sends no email of its own when the run broke the job', async () => {
    db.rows = [
      { id: 'run-1', job: 'watches', started_at: START.toISOString(), finished_at: END.toISOString(), ok: false, summary: 'Stopped with an error', warning: null, error: 'boom' },
      { id: 'run-0', job: 'watches', started_at: '2026-10-23T07:47:00.000Z', finished_at: '2026-10-23T07:49:00.000Z', ok: true, summary: 'Checked 107 of 107 watches', warning: null, error: null },
    ]
    await expect(recordJobRun('watches', async () => Promise.reject(new Error('boom')), () => ({ ok: true, summary: '' }), clock())).rejects.toThrow('boom')
    expect(sent).toEqual([])
  })
})

describe('recentJobRuns', () => {
  it('each job’s latest runs, for the nightly email', async () => {
    db.rows = [{ id: 'run-1', job: 'watches', started_at: START.toISOString(), finished_at: END.toISOString(), ok: false, summary: null, warning: null, error: 'boom' }]
    const runs = await recentJobRuns()
    expect(runs.get('watches')).toEqual([expect.objectContaining({ id: 'run-1', ok: false, error: 'boom', startedAt: START.toISOString() })])
  })

  it('none when migration 086 hasn’t been run', async () => {
    db.error = { message: 'Could not find the table \'public.job_run\' in the schema cache' }
    expect((await recentJobRuns()).size).toBe(0)
  })
})

describe('listJobRuns', () => {
  it('says when migration 086 hasn’t been run', async () => {
    db.error = { message: 'Could not find the table \'public.job_run\' in the schema cache' }
    expect((await listJobRuns()).available).toBe(false)
  })

  it('each job’s runs, as the tab reads them', async () => {
    db.rows = [{ id: 'r', job: 'watches', started_at: START.toISOString(), finished_at: null, ok: null, summary: null, warning: null, error: null }]
    const { available, runs } = await listJobRuns()
    expect(available).toBe(true)
    expect(runs.watches).toEqual([{ id: 'r', job: 'watches', startedAt: START.toISOString(), finishedAt: null, ok: null, summary: null, warning: null, error: null, kinds: null }])
  })

  it('reads what each run read of each kind', async () => {
    db.rows = [{ id: 'r', job: 'watches', started_at: START.toISOString(), finished_at: END.toISOString(), ok: true, summary: '', warning: null, error: null, kinds: { philly: { menus: { of: 33, read: 0 } } } }]
    expect((await listJobRuns()).runs.watches[0].kinds).toEqual({ philly: { menus: { of: 33, read: 0 } } })
  })

  // Nov 23: a page that shows one job's runs reads one job's (Sentry's
  // N+1: Main dishes read all seven jobs' on every load).
  it('reads only the jobs asked for', async () => {
    db.calls.length = 0
    db.rows = [{ id: 'r', job: 'watches', started_at: START.toISOString(), finished_at: null, ok: null, summary: null, warning: null, error: null }]
    const { runs } = await listJobRuns('philly', ['watches'])
    const reads = db.calls.filter((c) => c.op === 'select')
    expect(reads).toHaveLength(1)
    expect(reads[0].filters).toContainEqual(['eq', 'job', 'watches'])
    expect(runs.watches).toHaveLength(1)
    expect(runs['sync-hours']).toEqual([])
  })

  it('without migration 087, reads the runs without it', async () => {
    db.errorFor = (c) => (c.op === 'select' && String(c.values?.columns).includes('kinds') ? { message: 'column job_run.kinds does not exist' } : null)
    db.rows = [{ id: 'r', job: 'watches', started_at: START.toISOString(), finished_at: null, ok: null, summary: null, warning: null, error: null }]
    const { available, runs } = await listJobRuns()
    expect(available).toBe(true)
    expect(runs.watches[0]).toMatchObject({ id: 'r', kinds: null })
  })
})

// Nov 20: the watches run once per community, each run saved under it; a
// community reads its own runs and the whole site's, never another's.
describe('a community’s runs (migration 101)', () => {
  afterEach(() => {
    db.calls.length = 0
    db.error = null
    db.errorFor = null
    db.rows = []
  })
  const clock = () => () => START
  const onlyOwnAndSite = ['or', '', 'community_id.is.null,community_id.eq."philly"']

  it('saves which community the run was for', async () => {
    await recordJobRun('watches', async () => null, () => ({ ok: true, summary: '' }), clock(), 'philly')
    expect(db.calls.find((c) => c.op === 'insert')!.values).toMatchObject({ job: 'watches', community_id: 'philly' })
  })

  it('saves a whole-site job’s run without one', async () => {
    await recordJobRun('sync-hours', async () => null, () => ({ ok: true, summary: '' }), clock())
    expect(db.calls.find((c) => c.op === 'insert')!.values).not.toHaveProperty('community_id')
  })

  it('without migration 101, saves the run all the same', async () => {
    db.errorFor = (c) => (c.op === 'insert' && c.values && 'community_id' in c.values ? { message: 'Could not find the \'community_id\' column of \'job_run\' in the schema cache' } : null)
    await recordJobRun('watches', async () => null, () => ({ ok: true, summary: 'Checked 1' }), clock(), 'philly')
    expect(db.calls.filter((c) => c.op === 'insert').map((c) => c.values)).toEqual([expect.objectContaining({ community_id: 'philly' }), { job: 'watches', started_at: START.toISOString() }])
    expect(db.calls.find((c) => c.op === 'update')!.values).toMatchObject({ ok: true, summary: 'Checked 1' })
  })

  it('the tab reads its community’s runs and the whole site’s', async () => {
    await listJobRuns('philly')
    const reads = db.calls.filter((c) => c.op === 'select')
    expect(reads.length).toBeGreaterThan(0)
    expect(reads.every((c) => c.filters.some((f) => JSON.stringify(f) === JSON.stringify(onlyOwnAndSite)))).toBe(true)
  })

  it('the nightly email does too', async () => {
    await recentJobRuns('philly')
    const reads = db.calls.filter((c) => c.op === 'select')
    expect(reads.every((c) => c.filters.some((f) => JSON.stringify(f) === JSON.stringify(onlyOwnAndSite)))).toBe(true)
  })

  it('without migration 101, reads every run', async () => {
    db.errorFor = (c) => (c.op === 'select' && c.filters.some((f) => f[0] === 'or') ? { message: 'column job_run.community_id does not exist' } : null)
    db.rows = [{ id: 'r', job: 'watches', started_at: START.toISOString(), finished_at: null, ok: null, summary: null, warning: null, error: null }]
    const { available, runs } = await listJobRuns('philly')
    expect(available).toBe(true)
    expect(runs.watches[0]).toMatchObject({ id: 'r' })
    expect((await recentJobRuns('philly')).get('watches')).toHaveLength(1)
  })
})

// Nov 29: Sentry's N+1 on GET /api/admin/watches/jobs. The Watches tab read
// its seven jobs' runs a query a job; migration 120's latest_job_runs
// reads them all in one.
describe('each job’s latest runs in one query (migration 120)', () => {
  const run = (id: string, job: string, at: string) => ({ id, job, started_at: at, finished_at: null, ok: true, summary: '', warning: null, error: null, kinds: null })

  it('the Watches tab reads every job’s runs in one query, none a job at a time', async () => {
    db.rpc = { data: [run('w1', 'watches', '2026-11-28T07:00:00Z'), run('s1', 'sync-hours', '2026-11-28T06:00:00Z')], error: null }
    const { available, runs } = await listJobRuns('philly')
    expect(db.rpcCalls).toHaveLength(1)
    expect(db.calls.filter((c) => c.op === 'select')).toHaveLength(0)
    expect(db.rpcCalls[0]).toMatchObject({ fn: 'latest_job_runs', args: { p_per_job: 1, p_community: 'philly' } })
    expect(available).toBe(true)
    expect(runs.watches.map((r) => r.id)).toEqual(['w1'])
    expect(runs['sync-hours'].map((r) => r.id)).toEqual(['s1'])
  })

  it('keeps the jobs the page shows, and sorts each job’s runs newest first', async () => {
    db.rpc = { data: [run('old', 'watches', '2026-11-20T07:00:00Z'), run('new', 'watches', '2026-11-28T07:00:00Z'), run('s1', 'sync-hours', '2026-11-28T06:00:00Z')], error: null }
    const { runs } = await listJobRuns(undefined, ['watches'])
    expect(runs.watches.map((r) => r.id)).toEqual(['new', 'old'])
    expect(runs['sync-hours']).toEqual([])
  })

  // The combined jobs read runs the Watches list and Main dishes side by
  // side; inside its shareReads only an identical GET is read once.
  it('asks the same way whichever jobs a page shows, by GET, so the combined jobs read makes it once', async () => {
    db.rpc = { data: [], error: null }
    await listJobRuns('philly')
    await listJobRuns('philly', ['watches'])
    await listJobRuns('philly', ['look-again'])
    expect(db.rpcCalls).toHaveLength(3)
    for (const call of db.rpcCalls) {
      expect(call.args).toEqual(db.rpcCalls[0].args)
      expect(call.options).toMatchObject({ get: true })
    }
    expect(db.rpcCalls[0].args.p_jobs).toEqual(expect.arrayContaining(['watches', 'look-again', 'sync-hours']))
  })

  it('leaves the community off, rather than sending the word null, for the whole site', async () => {
    db.rpc = { data: [], error: null }
    await listJobRuns()
    expect(db.rpcCalls[0].args.p_community).toBeUndefined()
  })

  it('the nightly email reads its last three of each in one query too', async () => {
    db.rpc = { data: [run('w1', 'watches', '2026-11-28T07:00:00Z')], error: null }
    const runs = await recentJobRuns('philly')
    expect(db.rpcCalls[0].args).toMatchObject({ p_per_job: 3, p_community: 'philly' })
    expect(db.calls.filter((c) => c.op === 'select')).toHaveLength(0)
    expect(runs.get('watches')?.map((r) => r.id)).toEqual(['w1'])
  })

  // Nov 29: the screens use only a job's newest run; the email compares
  // the newest with the two before. The 14 the screens read were for a
  // history none of them drew.
  it('the screens read each job’s newest run, the email its last three', async () => {
    db.rpc = { data: [], error: null }
    await listJobRuns('philly')
    await recentJobRuns('philly')
    expect(db.rpcCalls[0].args.p_per_job).toBe(1)
    expect(db.rpcCalls[1].args.p_per_job).toBe(3)
  })

  it('without migration 120, reads a query a job as before', async () => {
    db.rows = [run('w1', 'watches', '2026-11-28T07:00:00Z')]
    const { available, runs } = await listJobRuns()
    expect(available).toBe(true)
    expect(db.rpcCalls).toHaveLength(1)
    expect(db.calls.filter((c) => c.op === 'select').length).toBeGreaterThan(1)
    expect(runs.watches.map((r) => r.id)).toEqual(['w1'])
  })

  it('a read that fails some other way is thrown, not taken for a missing function', async () => {
    db.rpc = { data: null, error: { message: 'canceling statement due to statement timeout' } }
    await expect(listJobRuns()).rejects.toThrow('statement timeout')
    expect(db.calls.filter((c) => c.op === 'select')).toHaveLength(0)
  })
})
