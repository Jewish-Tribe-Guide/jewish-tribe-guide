import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeListing } from '@/test/providerFixtures'
import type { Watch, WatchCheck } from '@/lib/watches'

const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  hoursJobPlaces: vi.fn(),
  searchHoursPages: vi.fn(),
  listWatches: vi.fn(),
  addWatch: vi.fn(),
  updateWatch: vi.fn(),
  removeWatch: vi.fn(),
  runAndRecord: vi.fn(),
  pending: [] as { target_id: string }[],
  jobFindings: vi.fn(),
}))
vi.mock('@/lib/rateLimit', () => ({ enforceRateLimit: async () => null }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: () => 'philly', resolveCommunity: async () => ({ slug: 'philly', timezone: 'America/New_York' }) }))
vi.mock('@/lib/hoursJobRun', async (real) => ({ ...(await real<typeof import('@/lib/hoursJobRun')>()), hoursJobPlaces: m.hoursJobPlaces, searchHoursPages: m.searchHoursPages }))
// The read the places and the findings share (approvedIn's comment).
vi.mock('@/lib/resourceStore', async (real) => ({ ...(await real<typeof import('@/lib/resourceStore')>()), listResourcesForAdmin: async () => [] }))
vi.mock('@/lib/watchStore', () => ({ listWatches: m.listWatches, addWatch: m.addWatch, updateWatch: m.updateWatch, removeWatch: m.removeWatch }))
vi.mock('@/lib/watchRunner', () => ({ runAndRecord: m.runAndRecord }))
vi.mock('@/lib/watchFindingStore', () => ({ jobFindings: m.jobFindings }))
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: () => {
      const q = { select: () => q, eq: () => q, in: () => q, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: m.pending, error: null }).then(ok) }
      return q
    },
  }),
}))

const { GET, POST } = await import('./route')
const { HOURS_FOUND_CREATOR, HOURS_OFF_CREATOR, HOURS_SEARCHED_CREATOR, PAGE_STOPPED_CREATOR, hoursOffUrl, hoursSearchedUrl } = await import('@/lib/hoursJob')
const { LISTING_PAGE_WATCH_CREATOR } = await import('@/lib/listingPageWatch')

const LMC = '0b6c4c1e-2f55-4a8e-9d57-3b7f0d6f4a21'
const MEI = '7d1f3c2a-9b8e-4c6d-a5f4-3e2d1c0b9a87'
const NONE = '3c9e1a7b-5d2f-4e8a-b6c4-1f0e9d8c7b6a'
const MIKVAH = {
  id: 'mikvah',
  label: 'Mikvah',
  detailFields: [
    { key: 'hours', label: 'Hours', type: 'hours' },
    { key: 'women_s_hours', label: 'Women’s Hours', type: 'hours' },
    { key: 'men_s_hours', label: 'Men’s Hours', type: 'hours' },
  ],
}
const req = (method: string, body?: unknown, query = '') => new Request(`http://x/api/admin/watches/hours${query}`, { method, body: body === undefined ? undefined : JSON.stringify(body) })
const check = (result: WatchCheck['result']): WatchCheck => ({ at: new Date().toISOString(), what: 'hours', from: null, result, read: [], differences: [], queue: null })
const w = (over: Partial<Watch>) =>
  ({ id: 'w1', communityId: 'philly', kind: 'website', url: 'https://lmcmikvah.org/', resourceId: LMC, active: true, createdBy: HOURS_FOUND_CREATOR, label: 'Lower Merion Community Mikvah · its website', lastRunAt: new Date().toISOString(), lastCheck: check('agrees'), ...over }) as Watch

beforeEach(() => {
  vi.clearAllMocks()
  m.pending = []
  m.jobFindings.mockResolvedValue({ findings: [], decided: new Map() })
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
  m.hoursJobPlaces.mockResolvedValue({
    categories: [MIKVAH],
    places: [
      makeListing({ id: LMC, category: 'mikvah', name: 'Lower Merion Community Mikvah', website: 'http://lmcmikvah.org/' }),
      makeListing({ id: MEI, category: 'mikvah', name: 'Mikvah Mei Shalva', website: 'https://philamikvah.org/' }),
      makeListing({ id: NONE, category: 'mikvah', name: 'No Website Mikvah' }),
    ],
  })
  m.searchHoursPages.mockResolvedValue({ found: [], unloaded: [] })
  m.listWatches.mockResolvedValue({ watches: [], available: true })
  m.addWatch.mockImplementation(async (_c: string, x: Partial<Watch>) => w({ id: 'new', lastRunAt: null, lastCheck: null, ...x }))
  m.runAndRecord.mockImplementation(async (x: Watch) => ({ watch: { ...x, lastRunAt: 'now', lastCheck: check('agrees') } }))
})

describe('GET /api/admin/watches/hours', () => {
  it('refuses anyone who isn’t this community’s admin', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await GET(req('GET'))).status).toBe(401)
    expect((await POST(req('POST', { action: 'off', resourceId: LMC }))).status).toBe(401)
  })

  it('lists each place with its pages, where each came from, what it found waiting to compare, and when one was decided', async () => {
    m.listWatches.mockResolvedValue({
      watches: [
        w({ id: 'home' }),
        w({ id: 'mens', url: 'https://lmcmikvah.org/mens-mikvah/', label: 'Lower Merion Community Mikvah · Men’s Mikvah' }),
        w({ id: 'given', url: 'https://lmcmikvah.org/keilim-mikvah/', createdBy: LISTING_PAGE_WATCH_CREATOR }),
      ],
      available: true,
    })
    // What it found, waiting to compare; and another's, decided.
    const finding = { id: 'f1', targetId: LMC, operation: 'update', lines: [] }
    const decided = { at: '2026-10-21T09:00:00Z', status: 'rejected' }
    m.jobFindings.mockResolvedValue({ findings: [finding, { ...finding, id: 'f2', targetId: 'elsewhere' }], decided: new Map([[MEI, decided]]) })
    const body = await (await GET(req('GET'))).json()
    expect(body.name).toBe('Mikvah hours')
    const lmc = body.places.find((p: { id: string }) => p.id === LMC)
    expect(lmc).toMatchObject({ findings: [finding], decided: null, off: false, reason: null, fields: ['Women’s Hours', 'Men’s Hours'] })
    expect(lmc.pages.map((p: { source: string }) => p.source)).toEqual(['Found from its website', 'Found from its website’s Men’s Mikvah link', 'Added by hand'])
    expect(body.places.find((p: { id: string }) => p.id === MEI).decided).toEqual(decided)
    expect(m.jobFindings).toHaveBeenCalledWith('philly', 'hours', expect.anything(), expect.anything())
    expect(await m.jobFindings.mock.calls[0][2]).toEqual([MIKVAH])
  })

  // The user, Oct 22: opening the page shows what was done; it searches
  // nothing (the morning's run and Check now do, recordSearch).
  it('says why a place has nothing read, as its last search said, searching nothing', async () => {
    const searched = (id: string, why: string) => w({ id: `s-${id}`, url: hoursSearchedUrl(id, 'hours'), resourceId: id, createdBy: HOURS_SEARCHED_CREATOR, active: false, lastError: why })
    m.listWatches.mockResolvedValue({ watches: [searched(MEI, 'Read its website: no weekly hours on it.')], available: true })
    const body = await (await GET(req('GET'))).json()
    const reason = (id: string) => body.places.find((p: { id: string }) => p.id === id).reason
    expect(reason(MEI)).toBe('Read its website: no weekly hours on it.')
    expect(reason(NONE)).toBe('No website on Google.')
    expect(reason(LMC)).toBe('Not searched yet.')
    expect(body.places.find((p: { id: string }) => p.id === MEI).pages).toEqual([])
    expect(m.searchHoursPages).not.toHaveBeenCalled()
    expect(m.addWatch).not.toHaveBeenCalled()
    expect(m.updateWatch).not.toHaveBeenCalled()
    // A place with pages says its pages' trouble; what a search said before goes unheard.
    m.listWatches.mockResolvedValue({ watches: [w({ lastCheck: check('nothing') }), searched(LMC, 'Its website took too long to read.'), w({ id: 'paused', resourceId: MEI, url: 'https://philamikvah.org/', active: false })], available: true })
    const again = await (await GET(req('GET'))).json()
    expect(again.places.find((p: { id: string }) => p.id === LMC).reason).toBe('Read its page: no weekly hours on it.')
    expect(again.places.find((p: { id: string }) => p.id === MEI).reason).toBeNull()
    expect(m.runAndRecord).not.toHaveBeenCalled()
  })
})

describe('the Shul times page (?job=times)', () => {
  const KESHER = '5e2d8c4a-1b3f-4d6e-9a7c-2f1e0d9c8b7a'
  beforeEach(() => {
    m.hoursJobPlaces.mockImplementation(async (_c: string, job: string) =>
      job === 'times'
        ? { categories: [{ id: 'synagogue', label: 'Shuls', detailFields: [{ key: 'minyanim', label: 'Davening Times', type: 'minyanim' }] }], places: [makeListing({ id: KESHER, category: 'synagogue', name: 'Kesher Israel', website: 'https://kesher.org/' })] }
        : { categories: [MIKVAH], places: [] },
    )
  })

  it('lists the shuls, with what their times’ search said, in its own words', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 's', url: hoursSearchedUrl(KESHER, 'times'), resourceId: KESHER, createdBy: HOURS_SEARCHED_CREATOR, active: false, lastError: 'Read its website: no davening times on it.' })], available: true })
    const body = await (await GET(req('GET', undefined, '?job=times'))).json()
    expect(m.hoursJobPlaces).toHaveBeenCalledWith('philly', 'times', expect.anything())
    expect(body.name).toBe('Shul times')
    expect(body.places[0]).toMatchObject({ id: KESHER, fields: ['Davening Times'], reason: 'Read its website: no davening times on it.' })
    // The hours search's record is for the hours page.
    m.listWatches.mockResolvedValue({ watches: [w({ id: 's', url: hoursSearchedUrl(KESHER, 'hours'), resourceId: KESHER, createdBy: HOURS_SEARCHED_CREATOR, active: false, lastError: 'x' })], available: true })
    expect((await (await GET(req('GET', undefined, '?job=times'))).json()).places[0].reason).toBe('Not searched yet.')
    m.listWatches.mockResolvedValue({ watches: [], available: true })
    // Check now searches it as a shul, and keeps what it said.
    await POST(req('POST', { action: 'check', resourceId: KESHER }, '?job=times'))
    expect(m.searchHoursPages).toHaveBeenCalledWith('https://kesher.org/', 'America/New_York', undefined, 'times')
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: hoursSearchedUrl(KESHER, 'times'), createdBy: HOURS_SEARCHED_CREATOR, active: false }))
    // And its POSTs are for its places.
    expect((await POST(req('POST', { action: 'off', resourceId: KESHER }))).status).toBe(400)
    expect((await POST(req('POST', { action: 'off', resourceId: KESHER }, '?job=times'))).status).toBe(200)
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ label: 'Kesher Israel: davening times not read' }))
  })
})

describe('a shul’s times, for its boxes and its Edit (?job=times)', () => {
  const SOI = '4a7a7af4-724c-4667-823b-df037f06cb00'
  const SHULS = { id: 'synagogue', label: 'Shuls', detailFields: [{ key: 'minyanim', label: 'Davening Times', type: 'minyanim' }] }
  const minyanim = [{ id: 'a', tefillah: 'shacharis', days: ['sun'], time: '8:00am' }]
  const week = { id: 'w', name: 'Times for Oct 21 – Oct 24', from: '2026-10-21', to: '2026-10-24', mode: 'replace', kind: 'week', minyanim: [] }
  beforeEach(() => {
    m.hoursJobPlaces.mockResolvedValue({ categories: [SHULS], places: [makeListing({ id: SOI, category: 'synagogue', name: 'Sons of Israel', website: 'https://soi.example/', minyanim, minyanim_schedules: [week] } as never)] })
  })

  it('each shul comes with its listing’s times, so a box can mark them; the hours page has none', async () => {
    // And its newsletter, one of its reads (the user, Oct 22); not a sender
    // skipped as not a shul.
    const news = w({ id: 'nl', resourceId: SOI, url: 'mailto:office@soi.example', createdBy: 'shul newsletters' })
    m.listWatches.mockResolvedValue({ watches: [news, w({ id: 'skip', resourceId: SOI, url: 'mailto:x@soi.example', createdBy: 'shul newsletters: not a shul' })], available: true })
    const body = await (await GET(req('GET', undefined, '?job=times'))).json()
    expect(body.places[0].times).toEqual({ key: 'minyanim', minyanim, schedules: [week] })
    expect(body.places[0].newsletters.map((x: Watch) => x.id)).toEqual(['nl'])
    m.hoursJobPlaces.mockResolvedValue({ categories: [MIKVAH], places: [makeListing({ id: LMC, category: 'mikvah', name: 'Lower Merion Community Mikvah' })] })
    expect((await (await GET(req('GET'))).json()).places[0]).not.toHaveProperty('times')
  })

  it('?item=: one shul’s listing and category, for its Edit; not one the page doesn’t read, nor a bad id', async () => {
    const body = await (await GET(req('GET', undefined, `?job=times&item=${SOI}`))).json()
    expect(body).toMatchObject({ ok: true, item: { id: SOI, name: 'Sons of Israel' }, category: { id: 'synagogue' } })
    expect(m.listWatches).not.toHaveBeenCalled()
    expect((await GET(req('GET', undefined, `?job=times&item=${LMC}`))).status).toBe(404)
    expect((await GET(req('GET', undefined, '?job=times&item=nope'))).status).toBe(400)
  })
})

describe('a mikvah’s sections, for its boxes and its Edit', () => {
  const SECTIONED = {
    id: 'mikvah',
    label: 'Mikvah',
    detailFields: [
      { key: 'womenTevillah', label: 'Women’s Tevillah', type: 'boolean', filterLabel: 'Women’s' },
      { key: 'menTevillah', label: 'Men’s Tevillah', type: 'boolean', filterLabel: 'Men’s' },
      { key: 'women_s_hours', label: 'Women’s Hours', type: 'hours', audienceKey: 'womenTevillah' },
      { key: 'women_s_notes', label: 'Women’s Notes', type: 'textarea', audienceKey: 'womenTevillah' },
      { key: 'men_s_hours', label: 'Men’s Hours', type: 'hours', audienceKey: 'menTevillah' },
    ],
  }
  const hours = { mon: { open: '20:30', close: '22:30' } }

  it('each mikvah comes with the sections it has, each with its hours and notes as listed', async () => {
    m.hoursJobPlaces.mockResolvedValue({ categories: [SECTIONED], places: [makeListing({ id: MEI, category: 'mikvah', name: 'Mikvah Mei Shalva', womenTevillah: true, women_s_notes: 'By appointment.', women_s_hours: hours } as never)] })
    const body = await (await GET(req('GET'))).json()
    expect(body.places[0].sections).toEqual([
      { section: 'womenTevillah', label: 'Women’s', hours: 'women_s_hours', notes: 'women_s_notes', labels: ['Women’s Hours', 'Women’s Notes'], now: { women_s_hours: hours, women_s_notes: 'By appointment.' } },
    ])
    expect((await GET(req('GET', undefined, `?item=${MEI}`))).status).toBe(200)
  })

  // Mikvah hours board 1's Contact box: only what Google doesn't keep.
  it('each mikvah comes with its phone and email as listed, less what Google keeps', async () => {
    const withEmail = { ...SECTIONED, hasPhone: true, detailFields: [...SECTIONED.detailFields, { key: 'e', label: 'Email', type: 'text' }] }
    m.hoursJobPlaces.mockResolvedValue({
      categories: [withEmail],
      places: [
        makeListing({ id: MEI, category: 'mikvah', name: 'Mikvah Mei Shalva', phone: '(267) 225-2651', e: 'centercitymikvah@gmail.com' } as never),
        makeListing({ id: LMC, category: 'mikvah', name: 'Lower Merion Community Mikvah', phone: '(484) 808-5626', placeId: 'ChIJ', googleFields: ['phone'], e: 'office@lmcmikvah.org' } as never),
      ],
    })
    const [mei, lmc] = (await (await GET(req('GET'))).json()).places
    expect(mei.contact).toEqual({
      name: 'Contact',
      fields: [
        { key: 'phone', label: 'Phone', kind: 'phone', value: '(267) 225-2651' },
        { key: 'e', label: 'Email', kind: 'email', value: 'centercitymikvah@gmail.com' },
      ],
    })
    expect(lmc.contact).toEqual({ name: 'Email', fields: [{ key: 'e', label: 'Email', kind: 'email', value: 'office@lmcmikvah.org' }] })
  })
})

describe('POST /api/admin/watches/hours', () => {
  // The user, Oct 21: an admin "can remove or replace them".
  it('stop: any page, found or given, kept and never read, so the search never adds it again', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'home' }), w({ id: 'mens', url: 'https://lmcmikvah.org/mens-mikvah/' })], available: true })
    const body = await (await POST(req('POST', { action: 'stop', resourceId: LMC, id: 'mens' }))).json()
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'mens', { createdBy: PAGE_STOPPED_CREATOR, active: false })
    expect(m.removeWatch).not.toHaveBeenCalled()
    expect(body.pages.map((p: { watch: Watch }) => p.watch.id)).toEqual(['home'])
    expect(body.stopped).toMatchObject([{ watch: { id: 'mens', active: false }, source: 'Stopped' }])
    expect(m.runAndRecord).not.toHaveBeenCalled()
    // Shown as stopped on the page, not as one it reads.
    const listed = await (await GET(req('GET'))).json()
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'home' }), w({ id: 'mens', url: 'https://lmcmikvah.org/mens-mikvah/', createdBy: PAGE_STOPPED_CREATOR, active: false })], available: true })
    const after = (await (await GET(req('GET'))).json()).places.find((p: { id: string }) => p.id === LMC)
    expect(listed.places.find((p: { id: string }) => p.id === LMC).stopped).toEqual([])
    expect(after.pages.map((p: { watch: Watch }) => p.watch.id)).toEqual(['home'])
    expect(after.stopped.map((p: { watch: Watch }) => p.watch.id)).toEqual(['mens'])
    // Not another place's page.
    expect((await POST(req('POST', { action: 'stop', resourceId: MEI, id: 'home' }))).status).toBe(400)
  })

  it('again: a stopped page read again, as given by hand, straight away; giving it again does the same', async () => {
    const stopped = w({ id: 'mens', url: 'https://lmcmikvah.org/mens-mikvah/', createdBy: PAGE_STOPPED_CREATOR, active: false })
    m.listWatches.mockResolvedValue({ watches: [stopped], available: true })
    const body = await (await POST(req('POST', { action: 'again', resourceId: LMC, id: 'mens' }))).json()
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'mens', { createdBy: LISTING_PAGE_WATCH_CREATOR, active: true })
    expect(m.runAndRecord).toHaveBeenCalledWith(expect.objectContaining({ id: 'mens', active: true, createdBy: LISTING_PAGE_WATCH_CREATOR }), undefined, undefined, { full: true })
    expect(body).toMatchObject({ pages: [{ watch: { id: 'mens' }, source: 'Added by hand' }], stopped: [] })

    vi.clearAllMocks()
    m.runAndRecord.mockImplementation(async (x: Watch) => ({ watch: x }))
    const given = await POST(req('POST', { action: 'give', resourceId: LMC, url: 'lmcmikvah.org/mens-mikvah' }))
    expect(given.status).toBe(200)
    expect(m.addWatch).not.toHaveBeenCalled()
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'mens', { createdBy: LISTING_PAGE_WATCH_CREATOR, active: true })
  })


  // The user, Oct 21: "A way to have it check again", on every row.
  it('check: its website searched now and what it finds added; its pages to read next, one request each', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'home' }), w({ id: 'mens', url: 'https://lmcmikvah.org/mens-mikvah/', lastCheck: check('differs') })], available: true })
    // Its pages and one more its website links to (the Shtiebel's
    // calendar, Oct 22): read today, not after the morning's search.
    m.searchHoursPages.mockResolvedValueOnce({ found: [{ url: 'https://lmcmikvah.org/mens-mikvah/', link: 'Men' }, { url: 'https://lmcmikvah.org/keilim/', link: 'Keilim' }], unloaded: [] })
    m.addWatch.mockImplementationOnce(async (_c: string, x: Partial<Watch>) => w({ id: 'keilim', lastRunAt: null, lastCheck: null, ...x }))
    const body = await (await POST(req('POST', { action: 'check', resourceId: LMC }))).json()
    expect(m.searchHoursPages).toHaveBeenCalledWith('http://lmcmikvah.org/', 'America/New_York', undefined, 'hours')
    // The new page, and (Dec 21) the search kept, pages found or not, so
    // the morning run knows when it's due again.
    expect(m.addWatch.mock.calls.map((c) => c[1].createdBy)).toEqual([HOURS_FOUND_CREATOR, HOURS_SEARCHED_CREATOR])
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: 'https://lmcmikvah.org/keilim/', resourceId: LMC, createdBy: HOURS_FOUND_CREATOR }))
    // Nothing read in this request: Sons of Israel's four pages, read by
    // the AI in one, passed the host's 60s (Oct 22).
    expect(m.runAndRecord).not.toHaveBeenCalled()
    expect(body.read).toEqual(['home', 'mens', 'keilim'])
    expect(body.pages.map((p: { watch: Watch }) => p.watch.id)).toEqual(['home', 'mens', 'keilim'])

    // Then each, a request of its own: that page read, the rest as they were.
    vi.clearAllMocks()
    const one = await (await POST(req('POST', { action: 'check', resourceId: LMC, id: 'mens' }))).json()
    expect(m.searchHoursPages).not.toHaveBeenCalled()
    expect(m.runAndRecord.mock.calls.map(([x]) => x.id)).toEqual(['mens'])
    expect(m.runAndRecord).toHaveBeenCalledWith(expect.objectContaining({ id: 'mens' }), undefined, undefined, { full: true })
    expect(one.pages.map((p: { watch: Watch }) => [p.watch.id, p.watch.lastRunAt])).toEqual([['home', expect.not.stringMatching(/^now$/)], ['mens', 'now']])
    // Not one of its pages: refused, nothing read.
    expect((await POST(req('POST', { action: 'check', resourceId: LMC, id: 'other' }))).status).toBe(400)
    expect(m.runAndRecord).toHaveBeenCalledTimes(1)

    // Not read yet, no page: searched, added, to read next.
    vi.clearAllMocks()
    m.listWatches.mockResolvedValue({ watches: [], available: true })
    m.searchHoursPages.mockResolvedValue({ found: [{ url: 'https://philamikvah.org/hours', link: 'Hours' }], unloaded: [] })
    m.addWatch.mockImplementation(async (_c: string, x: Partial<Watch>) => w({ id: 'found', lastRunAt: null, lastCheck: null, ...x }))
    const found = await (await POST(req('POST', { action: 'check', resourceId: MEI }))).json()
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: 'https://philamikvah.org/hours', resourceId: MEI, createdBy: HOURS_FOUND_CREATOR }))
    expect(found).toMatchObject({ reason: null, read: ['found'], pages: [{ watch: { id: 'found', lastRunAt: null } }] })

    // Nothing on its website: says so, and keeps it, for the page to show.
    m.searchHoursPages.mockResolvedValue({ found: [], unloaded: [] })
    m.addWatch.mockImplementation(async (_c: string, x: Partial<Watch>) => w({ id: 'searched', lastRunAt: null, lastCheck: null, ...x }))
    expect(await (await POST(req('POST', { action: 'check', resourceId: MEI }))).json()).toMatchObject({ pages: [], reason: 'Read its website: no weekly hours on it.' })
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: hoursSearchedUrl(MEI, 'hours'), resourceId: MEI, label: 'Mikvah Mei Shalva: hours searched', createdBy: HOURS_SEARCHED_CREATOR, active: false })
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'searched', { lastRunAt: expect.any(String), lastError: 'Read its website: no weekly hours on it.', pageHash: 'https://philamikvah.org/' })
    // Found one later: what it said goes, and the search is kept (Dec 21).
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'searched', url: hoursSearchedUrl(MEI, 'hours'), resourceId: MEI, createdBy: HOURS_SEARCHED_CREATOR, active: false })], available: true })
    m.searchHoursPages.mockResolvedValue({ found: [{ url: 'https://philamikvah.org/hours', link: 'Hours' }], unloaded: [] })
    m.addWatch.mockImplementation(async (_c: string, x: Partial<Watch>) => w({ id: 'found', lastRunAt: null, lastCheck: null, ...x }))
    m.updateWatch.mockClear()
    await POST(req('POST', { action: 'check', resourceId: MEI }))
    expect(m.removeWatch).not.toHaveBeenCalled()
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'searched', { lastRunAt: expect.any(String), lastError: null, pageHash: 'https://philamikvah.org/' })
  })

  it('check: not a place that’s turned off', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'home', active: false }), w({ id: 'off', url: hoursOffUrl(LMC), createdBy: HOURS_OFF_CREATOR, active: false })], available: true })
    expect((await POST(req('POST', { action: 'check', resourceId: LMC }))).status).toBe(400)
    expect(m.runAndRecord).not.toHaveBeenCalled()
  })

  // The user, Oct 21: "a way to replace the source".
  it('give with replaces: the new page read, the old one stopped so the search never adds it again', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'home' })], available: true })
    const body = await (await POST(req('POST', { action: 'give', resourceId: LMC, url: 'lmcmikvah.org/hours', replaces: 'home' }))).json()
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'home', { createdBy: PAGE_STOPPED_CREATOR, active: false })
    expect(body.pages.map((p: { watch: Watch }) => p.watch.url)).toEqual(['https://lmcmikvah.org/hours'])
    expect(body.stopped).toMatchObject([{ watch: { id: 'home' }, source: 'Stopped' }])
  })

  it('give: a page given by hand, read straight away, and its Off goes', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'off', url: hoursOffUrl(MEI), resourceId: MEI, createdBy: HOURS_OFF_CREATOR, active: false })], available: true })
    const body = await (await POST(req('POST', { action: 'give', resourceId: MEI, url: 'philamikvah.org/hours' }))).json()
    expect(m.removeWatch).toHaveBeenCalledWith('philly', 'off')
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: 'https://philamikvah.org/hours', resourceId: MEI, label: 'Mikvah Mei Shalva · hours on their website', createdBy: LISTING_PAGE_WATCH_CREATOR })
    expect(m.runAndRecord).toHaveBeenCalledWith(expect.objectContaining({ id: 'new' }), undefined, undefined, { full: true })
    expect(body).toMatchObject({ ok: true, off: false, pages: [{ source: 'Added by hand' }] })
  })

  // Nov 21, the save survey: the swap is done before the read, and a page
  // that won't save leaves its Off where it was.
  it('give: a read that fails still leaves the old page stopped and the Off gone', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'home' }), w({ id: 'off', url: hoursOffUrl(LMC), createdBy: HOURS_OFF_CREATOR, active: false })], available: true })
    m.runAndRecord.mockRejectedValueOnce(new Error('timeout'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await POST(req('POST', { action: 'give', resourceId: LMC, url: 'lmcmikvah.org/hours', replaces: 'home' }))).status).toBe(502)
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'home', { createdBy: PAGE_STOPPED_CREATOR, active: false })
    expect(m.removeWatch).toHaveBeenCalledWith('philly', 'off')
  })

  it('give: a page that won’t save keeps its Off', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'off', url: hoursOffUrl(MEI), resourceId: MEI, createdBy: HOURS_OFF_CREATOR, active: false })], available: true })
    m.addWatch.mockRejectedValueOnce(new Error('timeout'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await POST(req('POST', { action: 'give', resourceId: MEI, url: 'philamikvah.org/hours' }))).status).toBe(502)
    expect(m.removeWatch).not.toHaveBeenCalled()
  })

  it('give: refuses a page read for another place, or not a web address', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ url: 'https://lmcmikvah.org/' })], available: true })
    const taken = await POST(req('POST', { action: 'give', resourceId: MEI, url: 'http://www.lmcmikvah.org' }))
    expect(taken.status).toBe(409)
    expect((await taken.json()).errors[0]).toBe('That page is read for Lower Merion Community Mikvah already.')
    expect((await POST(req('POST', { action: 'give', resourceId: MEI, url: 'mailto:x@y.org' }))).status).toBe(400)
    // Oct 21: Moishe Zvi's was given the guide's own listing page.
    const own = await POST(req('POST', { action: 'give', resourceId: MEI, url: 'https://phillyjewishguide.com/philly/mikvah?item=af8839dc' }))
    expect(own.status).toBe(400)
    expect((await own.json()).errors[0]).toBe('That’s a page of this guide. Give the place’s own website.')
    expect(m.addWatch).not.toHaveBeenCalled()
  })

  it('off: kept, so the search leaves it alone, and its pages stay, not read', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'home' })], available: true })
    const body = await (await POST(req('POST', { action: 'off', resourceId: LMC }))).json()
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'home', { active: false })
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: hoursOffUrl(LMC), createdBy: HOURS_OFF_CREATOR, active: false }))
    expect(body).toMatchObject({ off: true, pages: [{ watch: { id: 'home', active: false } }] })
    expect(m.runAndRecord).not.toHaveBeenCalled()
  })

  it('on: its pages to read next; with none, its website searched now', async () => {
    m.listWatches.mockResolvedValue({ watches: [w({ id: 'home', active: false }), w({ id: 'off', url: hoursOffUrl(LMC), createdBy: HOURS_OFF_CREATOR, active: false })], available: true })
    expect(await (await POST(req('POST', { action: 'on', resourceId: LMC }))).json()).toMatchObject({ read: ['home'] })
    expect(m.removeWatch).toHaveBeenCalledWith('philly', 'off')
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'home', { active: true })
    expect(m.runAndRecord).not.toHaveBeenCalled()

    vi.clearAllMocks()
    m.listWatches.mockResolvedValue({ watches: [], available: true })
    m.searchHoursPages.mockResolvedValue({ found: [{ url: 'https://lmcmikvah.org/mens-mikvah/', link: 'Men’s Mikvah' }], unloaded: [] })
    m.addWatch.mockImplementation(async (_c: string, x: Partial<Watch>) => w({ id: 'found', ...x }))
    m.runAndRecord.mockImplementation(async (x: Watch) => ({ watch: x }))
    const body = await (await POST(req('POST', { action: 'on', resourceId: LMC }))).json()
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: 'https://lmcmikvah.org/mens-mikvah/', resourceId: LMC, label: 'Lower Merion Community Mikvah · Men’s Mikvah', createdBy: HOURS_FOUND_CREATOR })
    expect(body.pages.map((p: { source: string }) => p.source)).toEqual(['Found from its website’s Men’s Mikvah link'])
    expect(body.read).toEqual(['found'])
  })

  it('refuses a place whose hours aren’t read, and an unknown action', async () => {
    expect((await POST(req('POST', { action: 'off', resourceId: '9f8e7d6c-5b4a-4c3d-a2b1-0f9e8d7c6b5a' }))).status).toBe(400)
    expect((await POST(req('POST', { action: 'remove', resourceId: LMC }))).status).toBe(400)
    expect((await POST(req('POST', { action: 'stop', resourceId: LMC }))).status).toBe(400)
  })
})
