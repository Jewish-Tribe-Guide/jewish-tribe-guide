import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { Watch } from '@/lib/watches'

// The cron's own decisions: every active watch runs, one broken watch never
// stops the rest, each run is saved, and the admins hear about a watch only
// when it breaks or recovers. What a run does is tested where it lives
// (placeListRun, websiteWatch); the rules in watches.test.ts.

const mockList = vi.hoisted(() => vi.fn())
const mockUpdate = vi.hoisted(() => vi.fn())
vi.mock('@/lib/watchStore', () => ({ listAllWatches: mockList, updateWatch: mockUpdate }))
const mockListRead = vi.hoisted(() => vi.fn())
vi.mock('@/lib/placeListRun', () => ({ runPlaceListWatch: mockListRead }))
const mockWebsite = vi.hoisted(() => vi.fn())
vi.mock('@/lib/websiteWatch', async (real) => ({ ...(await real<typeof import('@/lib/websiteWatch')>()), readWebsite: mockWebsite }))
// A watch that breaks is told of in the nightly email (Nov 12), from its
// failingSince, not in an email of the run's own.
vi.mock('@/lib/email', () => ({}))
const mockEruvLines = vi.hoisted(() => vi.fn(async () => []))
vi.mock('@/lib/eruvLineRun', () => ({ runEruvLines: mockEruvLines }))
const mockSyncMenus = vi.hoisted(() => vi.fn(async () => [] as unknown[]))
const mockMenu = vi.hoisted(() => vi.fn())
vi.mock('@/lib/menuWatchRun', () => ({ syncMenuWatches: mockSyncMenus, runMenuWatch: mockMenu, menuOnPage: async () => null, newMenuReadBudget: () => ({ aiReads: 3 }) }))
const mockSyncRefuah = vi.hoisted(() => vi.fn(async () => [] as unknown[]))
vi.mock('@/lib/refuahMatchRun', () => ({ syncRefuahWatches: mockSyncRefuah }))
// Its own tests are refuahSuggestRun.test.ts; here it suggests nothing.
vi.mock('@/lib/refuahSuggestRun', () => ({ suggestRefuahHospitalsAll: vi.fn(async () => []) }))
const mockSyncHours = vi.hoisted(() => vi.fn(async () => [] as unknown[]))
vi.mock('@/lib/hoursJobRun', () => ({ syncHoursWatches: mockSyncHours }))
// Not mocked until Nov 18, it failed on every run here for want of a
// database, and only the log said so.
const mockSyncEruvSites = vi.hoisted(() => vi.fn(async () => [] as unknown[]))
vi.mock('@/lib/eruvWebsiteRun', async (real) => ({ ...(await real<typeof import('@/lib/eruvWebsiteRun')>()), syncEruvWebsiteWatches: mockSyncEruvSites }))
const mockListings = vi.hoisted(() => vi.fn(async () => ({ readsOf: (() => null) as (id: string) => 'times' | 'hours' | null, nameOf: () => null })))
vi.mock('@/lib/listingReads', () => ({ loadListings: mockListings }))
const mockListingPage = vi.hoisted(() => vi.fn())
vi.mock('@/lib/listingPageRun', () => ({ runListingPageWatch: mockListingPage }))
// The run's record: what the job ends with is saved (jobRunStore.test.ts
// has the saving).
const recordedOutcomes = vi.hoisted(() => [] as unknown[])
vi.mock('@/lib/jobRunStore', () => ({
  recordJobRun: async <T,>(job: string, run: () => Promise<T>, outcome: (r: T) => unknown, _now?: unknown, community?: string) => {
    const result = await run()
    recordedOutcomes.push({ job, ...(community ? { community } : {}), ...(outcome(result) as object) })
    return result
  },
}))

const { runWatches, WAIT_FOR_NO_WATCH_AFTER_MS } = await import('./watchesRun')
const { TOOK_TOO_LONG } = await import('./watchRunner')
// Every community's run, as one call, read as the route once answered.
const GET = async (...req: unknown[]) => (void req, Response.json(await runWatches()))

function watch(over: Partial<Watch>): Watch {
  return {
    id: 'w',
    communityId: 'philly',
    kind: 'website',
    url: 'https://example.org/',
    resourceId: null,
    label: null,
    active: true,
    createdAt: '2026-10-01T00:00:00.000Z',
    createdBy: null,
    lastRunAt: null,
    lastOkAt: null,
    lastError: null,
    failingSince: null,
    lastFiled: null,
    pageHash: null,
    pageChangedAt: null,
    lastCheck: null,
    ...over,
  }
}

const request = () => new NextRequest('http://localhost/api/cron/watches')

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'test')
  delete process.env.CRON_SECRET
  mockUpdate.mockResolvedValue(undefined)
  mockListRead.mockResolvedValue({ ok: true, filed: 0 })
  mockWebsite.mockResolvedValue({ ok: true, filed: 0, pageHash: 'h' })
})

afterEach(() => {
  vi.unstubAllEnvs()
  for (const m of [mockList, mockUpdate, mockListRead, mockWebsite]) m.mockReset()
  recordedOutcomes.length = 0
  vi.restoreAllMocks()
})

describe('/api/cron/watches', () => {
  // Dec 29: the run had no finish on its record and ten watches unread,
  // because one read never came back and the run waited on it to the end.
  it('finishes when one read never comes back: that watch is not working, the rest are read', async () => {
    vi.useFakeTimers()
    try {
      mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'hung', url: 'https://hung.org/' }), watch({ id: 'fine', url: 'https://fine.org/' })] })
      mockWebsite.mockImplementation((url: string) => (url === 'https://hung.org/' ? new Promise(() => {}) : Promise.resolve({ ok: true, filed: 0, pageHash: 'h' })))
      const run = runWatches('philly')
      await vi.advanceTimersByTimeAsync(WAIT_FOR_NO_WATCH_AFTER_MS + 1_000)
      const body = await run
      expect(body.run).toMatchObject({ active: 2, ran: 2, notWorking: 1 })
      expect(mockUpdate).toHaveBeenCalledWith('philly', 'hung', expect.objectContaining({ lastError: TOOK_TOO_LONG }))
      expect(recordedOutcomes).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  // The user, Oct 31: off means nothing is read and nothing is paid for, in
  // that community only.
  it('reads nothing a community turned off, and another community’s pages still', async () => {
    const marker = watch({ id: 'off', createdBy: 'job off', url: 'https://guide.invalid/job-off/other', active: false })
    mockList.mockResolvedValue({
      available: true,
      watches: [marker, watch({ id: 'here', url: 'https://a.org/here' }), watch({ id: 'there', communityId: 'ues', url: 'https://a.org/there' })],
    })
    await GET(request())
    expect(mockWebsite.mock.calls.map(([url]) => url)).toEqual(['https://a.org/there'])
  })

  // Oct 17: each food place's menu link has a watch, made by the run itself.
  it('gives the menu links their watches first, then runs a community’s on one shared AI budget', async () => {
    const order: string[] = []
    mockSyncMenus.mockImplementationOnce(async () => (order.push('sync'), [{ community: 'philly', added: 1, removed: 0 }]))
    mockList.mockImplementation(async () => (order.push('list'), {
      available: true,
      watches: [
        watch({ id: 'm1', url: 'https://judah.example/menu', resourceId: 'r1', createdBy: 'menu links', pageHash: 'old' }),
        watch({ id: 'm2', url: 'https://sweetbox.example/menu', resourceId: 'r2', createdBy: 'menu links' }),
      ],
    }))
    mockMenu.mockResolvedValue({ ok: true, filed: 0, pageHash: 'h' })
    const body = await (await GET(request())).json()
    expect(order).toEqual(['sync', 'list'])
    expect(body.menus).toEqual([{ community: 'philly', added: 1, removed: 0 }])
    expect(mockMenu).toHaveBeenCalledTimes(2)
    expect(mockMenu.mock.calls[0][0]).toMatchObject({ url: 'https://judah.example/menu', resourceId: 'r1', pageHash: 'old' })
    expect(mockMenu.mock.calls[0][1]).toBe(mockMenu.mock.calls[1][1])
    expect(mockWebsite).not.toHaveBeenCalled()
  })

  // Nov 20: one budget for every community let the first spend it all.
  it('gives each community its own AI budget', async () => {
    mockList.mockResolvedValue({
      available: true,
      watches: [
        watch({ id: 'm1', url: 'https://judah.example/menu', resourceId: 'r1', createdBy: 'menu links' }),
        watch({ id: 'm2', communityId: 'ues', url: 'https://sweetbox.example/menu', resourceId: 'r2', createdBy: 'menu links' }),
      ],
    })
    mockMenu.mockResolvedValue({ ok: true, filed: 0, pageHash: 'h' })
    await GET(request())
    expect(mockMenu).toHaveBeenCalledTimes(2)
    expect(mockMenu.mock.calls[0][1]).not.toBe(mockMenu.mock.calls[1][1])
  })

  // Oct 21: each hospital is matched to Refuah by the run itself.
  it('matches the hospitals to Refuah before listing the watches, so a new match is read the same morning', async () => {
    const order: string[] = []
    mockSyncRefuah.mockImplementationOnce(async () => (order.push('refuah'), [{ community: 'philly', added: 1, removed: 0 }]))
    mockList.mockImplementation(async () => (order.push('list'), { available: true, watches: [] }))
    const body = await (await GET(request())).json()
    expect(order).toEqual(['refuah', 'list'])
    expect(body.hospitals).toEqual([{ community: 'philly', added: 1, removed: 0 }])
  })

  // Oct 21: each mikvah's pages of hours are found from its website.
  it('finds the mikvahs’ hours pages before listing the watches, so a new page is read the same morning', async () => {
    const order: string[] = []
    mockSyncHours.mockImplementationOnce(async () => (order.push('hours'), [{ community: 'philly', added: 2, removed: 0 }]))
    mockList.mockImplementation(async () => (order.push('list'), { available: true, watches: [] }))
    const body = await (await GET(request())).json()
    expect(order).toEqual(['hours', 'list'])
    expect(body.hours).toEqual([{ community: 'philly', added: 2, removed: 0 }])
  })

  it('a failure finding hours pages never stops the rest', async () => {
    mockSyncHours.mockRejectedValueOnce(new Error('db down'))
    mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'site', url: 'https://bzbi.org/worship/' })] })
    const body = await (await GET(request())).json()
    expect(body.results.map((r: { id: string }) => r.id)).toEqual(['site'])
  })

  it('Refuah being down never stops the rest', async () => {
    mockSyncRefuah.mockRejectedValueOnce(new Error('Refuah answered 502'))
    mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'site', url: 'https://bzbi.org/worship/' })] })
    const body = await (await GET(request())).json()
    expect(body.results.map((r: { id: string }) => r.id)).toEqual(['site'])
  })

  it('a failure making the menu watches never stops the rest', async () => {
    mockSyncMenus.mockRejectedValueOnce(new Error('db down'))
    mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'site', url: 'https://bzbi.org/worship/' })] })
    const body = await (await GET(request())).json()
    expect(body.results.map((r: { id: string }) => r.id)).toEqual(['site'])
  })

  // Each step's failure went only to the log, and the run was recorded as
  // fine: a broken step was never on the Watches tab or in an email
  // (Nov 18 review).
  it('a step that failed is in the run, not only the log', async () => {
    mockSyncMenus.mockRejectedValueOnce(new Error('db down'))
    mockSyncRefuah.mockRejectedValueOnce(new Error('Refuah answered 502'))
    mockEruvLines.mockRejectedValueOnce(new Error('ORS down'))
    mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'site', url: 'https://bzbi.org/worship/' })] })
    const body = await (await GET(request())).json()
    expect(body.run.failedSteps).toEqual(['menu links', 'Refuah', 'eruv lines'])
  })

  it('runs every active watch with its own reader, and saves each run', async () => {
    mockList.mockResolvedValue({
      available: true,
      watches: [
        watch({ id: 'k', url: 'https://vaad.example/establishments/', createdBy: 'place list', label: 'Made-up Vaad' }),
        watch({ id: 'site', url: 'https://bzbi.org/worship/' }),
        watch({ id: 'paused', active: false }),
      ],
    })
    const body = await (await GET(request())).json()
    expect(mockListRead).toHaveBeenCalledWith(expect.objectContaining({ communityId: 'philly', url: 'https://vaad.example/establishments/', label: 'Made-up Vaad' }), expect.anything(), expect.anything())
    expect(mockWebsite).toHaveBeenCalledWith('https://bzbi.org/worship/')
    expect(body.results.map((r: { id: string }) => r.id)).toEqual(['k', 'site'])
    expect(mockUpdate.mock.calls.map(([, id]) => id)).toEqual(['k', 'site'])
  })

  it('keeps going past a watch that throws, and records when it broke, for the nightly email', async () => {
    mockList.mockResolvedValue({
      available: true,
      watches: [watch({ id: 'bad', url: 'https://vaad.example/establishments/', createdBy: 'place list', label: 'Made-up Vaad' }), watch({ id: 'good' })],
    })
    mockListRead.mockRejectedValue(new Error('boom'))
    await GET(request())
    expect(mockWebsite).toHaveBeenCalled()
    const saved = mockUpdate.mock.calls.find(([, id]) => id === 'bad')![2]
    expect(saved).toMatchObject({ lastError: 'boom', failingSince: expect.any(String) })
  })

  // Nov 18 review: a save that failed (one Supabase blip) rejected the
  // whole run, so every watch still in line went unread that night.
  it('keeps going past a watch whose save fails, and counts it as not working', async () => {
    mockList.mockResolvedValue({
      available: true,
      watches: [watch({ id: 'a', url: 'https://a.example/' }), watch({ id: 'b', url: 'https://b.example/' }), watch({ id: 'c', url: 'https://c.example/' })],
    })
    mockUpdate.mockImplementation(async (_c: string, id: string) => {
      if (id === 'a') throw new Error('Couldn’t save the watch: connection reset')
    })
    const body = await (await GET(request())).json()
    expect(mockUpdate.mock.calls.map(([, id]) => id).sort()).toEqual(['a', 'b', 'c'])
    expect(body.results.find((r: { id: string }) => r.id === 'a')).toMatchObject({ ok: false, error: expect.stringContaining('connection reset') })
    expect(body.run).toMatchObject({ ran: 3, notWorking: 1, left: 0 })
  })

  // So it isn't in the next night's email again: that reads failingSince.
  it('keeps when a watch already broken first broke', async () => {
    mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'bad', failingSince: '2026-10-05T07:00:00.000Z' })] })
    mockWebsite.mockResolvedValue({ ok: false, error: 'The page answered 403' })
    await GET(request())
    const saved = mockUpdate.mock.calls.find(([, id]) => id === 'bad')![2]
    expect(saved).toMatchObject({ failingSince: '2026-10-05T07:00:00.000Z' })
  })

  it('a broken watch that works again is no longer broken', async () => {
    mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'mended', failingSince: '2026-10-05T07:00:00.000Z' })] })
    await GET(request())
    const saved = mockUpdate.mock.calls.find(([, id]) => id === 'mended')![2]
    expect(saved).toMatchObject({ failingSince: null })
  })

  // Until Dec 30 Philadelphia's Keystone-K list ran from code alone here.
  it('runs nothing, and records nothing, when migration 070 hasn’t been run', async () => {
    mockList.mockResolvedValue({ available: false, watches: [] })
    const body = await (await GET(request())).json()
    expect(body).toMatchObject({ recorded: false, results: [], run: { active: 0, ran: 0 } })
    expect(mockListRead).not.toHaveBeenCalled()
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  // Nov 20: a run per community, each with its own five minutes
  // (route.ts starts them). One reads its own community's alone.
  it('one community’s run reads that community’s watches and steps alone, recorded under it', async () => {
    const ran: string[] = []
    mockList.mockResolvedValue({
      available: true,
      watches: [watch({ id: 'p', communityId: 'philly', url: 'https://philly.example/' }), watch({ id: 'u', communityId: 'ues', url: 'https://ues.example/' })],
    })
    mockWebsite.mockImplementation(async (url: string) => (ran.push(url), { ok: true, filed: 0, pageHash: 'h' }))
    await runWatches('ues')
    expect(ran).toEqual(['https://ues.example/'])
    expect(mockSyncMenus).toHaveBeenCalledWith('ues')
    expect(mockSyncRefuah).toHaveBeenCalledWith(undefined, 'ues')
    expect(mockSyncHours).toHaveBeenCalledWith(undefined, undefined, expect.any(Number), 'ues')
    expect(mockSyncEruvSites).toHaveBeenCalledWith('ues')
    expect(mockEruvLines).toHaveBeenCalledWith(undefined, 'ues')
    expect(recordedOutcomes).toEqual([expect.objectContaining({ job: 'watches', community: 'ues' })])
  })

  // Oct 24: the run checked the watches in the order they were added and
  // was cut off after 29 of 107 every morning, the newest never reached.
  describe('the order, and the time it has (Oct 24)', () => {
    it('checks the kosher lists first and the menus last, whatever order they were added in', async () => {
      const ran: string[] = []
      mockList.mockResolvedValue({
        available: true,
        watches: [
          watch({ id: 'menu', url: 'https://judah.example/menu', resourceId: 'r1', createdBy: 'menu links', lastRunAt: '2026-10-23T07:48:00.000Z' }),
          watch({ id: 'site', url: 'https://bzbi.org/worship/', lastRunAt: '2026-10-23T07:48:00.000Z' }),
          watch({ id: 'k', url: 'https://vaad.example/establishments/', createdBy: 'place list', label: 'Made-up Vaad', lastRunAt: '2026-10-23T07:48:00.000Z' }),
        ],
      })
      vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-24T07:47:00.000Z'))
      mockListRead.mockImplementation(async () => (ran.push('k'), { ok: true, filed: 0 }))
      mockWebsite.mockImplementation(async () => (ran.push('site'), { ok: true, filed: 0, pageHash: 'h' }))
      mockMenu.mockImplementation(async () => (ran.push('menu'), { ok: true, filed: 0, pageHash: 'h' }))
      await GET(request())
      expect(ran).toEqual(['k', 'site', 'menu'])
    })

    // Nov 18 review: the page search before the watches could take most
    // of the run, every place every night; now it stops starting at 60s.
    it('gives the shul and mikvah page search a minute of the run', async () => {
      const start = Date.parse('2026-10-24T07:47:00.000Z')
      vi.spyOn(Date, 'now').mockReturnValue(start)
      mockList.mockResolvedValue({ available: true, watches: [] })
      await GET(request())
      expect(mockSyncHours).toHaveBeenCalledWith(undefined, undefined, start + 60_000, undefined)
    })

    it('starts no watch after 220 seconds, and says how many it left for the next night', async () => {
      let clock = Date.parse('2026-10-24T07:47:00.000Z')
      vi.spyOn(Date, 'now').mockImplementation(() => clock)
      mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'a' }), watch({ id: 'b' }), watch({ id: 'c' }), watch({ id: 'd' })] })
      // One site, so a page at a time, each 115s: a and b started; c, at
      // 230s, isn't. (250s until Nov 18, which would have started it: a
      // calendar's two-week read started that late ran past the run's 300.)
      mockWebsite.mockImplementation(async () => ((clock += 115_000), { ok: true, filed: 0, pageHash: 'h' }))
      const body = await (await GET(request())).json()
      expect(body.results.map((r: { id: string }) => r.id)).toEqual(['a', 'b'])
      expect(body.left).toBe(2)
      expect(recordedOutcomes).toEqual([
        { job: 'watches', ok: true, summary: 'Checked 2 of 4 watches', warning: 'Ran out of time: 2 left for the next night', kinds: { philly: { other: { of: 4, read: 2 } } } },
      ])
    })

    // Oct 26: 9 shul pages the night's reads ran out for counted as read.
    it('one the night’s reads ran out for isn’t checked or read, and isn’t saved as a run', async () => {
      mockList.mockResolvedValue({
        available: true,
        watches: [
          watch({ id: 'm1', url: 'https://a.example/menu', resourceId: 'r1', createdBy: 'menu links', pageHash: 'old' }),
          watch({ id: 'm2', url: 'https://b.example/menu', resourceId: 'r2', createdBy: 'menu links', pageHash: 'old' }),
        ],
      })
      mockMenu.mockResolvedValueOnce({ ok: true, filed: 0, pageHash: 'h' }).mockResolvedValueOnce({ ok: true, filed: 0, skipped: true })
      await GET(request())
      expect(recordedOutcomes).toEqual([
        { job: 'watches', ok: true, summary: 'Checked 1 of 2 watches', warning: 'Ran out of reads: 1 not read, for the next night', kinds: { philly: { menus: { of: 2, read: 1 } } } },
      ])
      expect(mockUpdate).toHaveBeenCalledTimes(1)
    })

    // Oct 25: one at a time, six slow AI reads left 33 of 107 unread.
    it('reads six sites at once, but one site a page at a time', async () => {
      let reading = 0
      let most = 0
      let onRefuah = 0
      let mostOnRefuah = 0
      mockWebsite.mockImplementation(async (url: string) => {
        const refuah = url.includes('refuah.com')
        reading++
        most = Math.max(most, reading)
        if (refuah) mostOnRefuah = Math.max(mostOnRefuah, ++onRefuah)
        await new Promise((r) => setTimeout(r, 5))
        reading--
        if (refuah) onRefuah--
        return { ok: true, filed: 0, pageHash: 'h' }
      })
      const sites = Array.from({ length: 8 }, (_, i) => watch({ id: `s${i}`, url: `https://site${i}.example/` }))
      mockList.mockResolvedValue({ available: true, watches: [...sites, watch({ id: 'h1', url: 'https://refuah.com/hospitals/a', createdBy: 'admin' }), watch({ id: 'h2', url: 'https://refuah.com/hospitals/b', createdBy: 'admin' })] })
      const body = await (await GET(request())).json()
      expect(body.results).toHaveLength(10)
      expect(body.left).toBe(0)
      expect(most).toBe(6)
      expect(mockWebsite.mock.calls.filter(([u]) => String(u).includes('refuah.com'))).toHaveLength(2)
      expect(mostOnRefuah).toBe(1)
    })

    it('records a run that got to everything', async () => {
      mockList.mockResolvedValue({ available: true, watches: [watch({ id: 'a' }), watch({ id: 'b', failingSince: '2026-10-22T07:00:00.000Z' })] })
      mockWebsite.mockResolvedValueOnce({ ok: true, filed: 0, pageHash: 'h' }).mockResolvedValueOnce({ ok: false, error: 'The page answered 403' })
      await GET(request())
      expect(recordedOutcomes).toEqual([{ job: 'watches', ok: true, summary: 'Checked 2 of 2 watches · 1 not working', warning: null, kinds: { philly: { other: { of: 2, read: 1 } } } }])
    })

    // Oct 25: for the Watches tab's line per kind (nightKinds.ts).
    it('records how many of each kind it read, per community', async () => {
      mockList.mockResolvedValue({
        available: true,
        watches: [
          watch({ id: 'k', url: 'https://vaad.example/establishments/', createdBy: 'place list', label: 'Made-up Vaad' }),
          watch({ id: 'menu', url: 'https://judah.example/menu', resourceId: 'r1', createdBy: 'menu links', communityId: 'ues' }),
        ],
      })
      mockListRead.mockResolvedValue({ ok: true, filed: 0 })
      mockMenu.mockResolvedValue({ ok: false, error: 'The page answered 404' })
      await GET(request())
      expect(recordedOutcomes[0]).toMatchObject({ kinds: { philly: { kosher: { of: 1, read: 1 } }, ues: { menus: { of: 1, read: 0 } } } })
    })

    // Oct 25: Mikvah Moishe Zvi's page, found as "its website", was saved
    // as Minyan times.
    it('counts a listing’s page by its category', async () => {
      mockList.mockResolvedValue({
        available: true,
        watches: [watch({ id: 'z', url: 'https://www.mikvahwestphilly.com/', resourceId: 'm1', label: 'Mikvah Moishe Zvi · its website', createdBy: 'listing pages (found)' })],
      })
      mockListings.mockResolvedValue({ readsOf: (id: string) => (id === 'm1' ? 'hours' : null), nameOf: () => null })
      mockListingPage.mockResolvedValue({ ok: true, filed: 0, pageHash: 'h' })
      await GET(request())
      expect(mockListings).toHaveBeenCalledWith(['philly'])
      expect(recordedOutcomes[0]).toMatchObject({ kinds: { philly: { hours: { of: 1, read: 1 } } } })
    })
  })
})
