import { beforeEach, describe, expect, it, vi } from 'vitest'

// Hospitals suggested from Refuah's own list (decided Dec 23). Made-up
// hospitals; Refuah's service and Google are stood in for.
const m = vi.hoisted(() => ({
  categories: [] as unknown[],
  rows: [] as unknown[],
  watches: [] as unknown[],
  earlier: [] as unknown[],
  submit: vi.fn(),
  google: vi.fn(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({ from: () => { const q = { select: () => q, eq: () => q, order: () => q, range: () => q, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: m.earlier, error: null }).then(ok) }; return q } }),
}))
vi.mock('@/lib/categoryStore', () => ({ listCategoriesUncached: async () => m.categories }))
vi.mock('@/lib/resourceStore', () => ({ listResourcesForAdmin: async () => m.rows, approvedIn: (rows: unknown[]) => rows, normalizeRow: (r: unknown) => r }))
vi.mock('@/lib/communityStore', () => ({ readCommunity: async () => ({ mapCenter: { lat: 40, lng: -75 } }) }))
vi.mock('@/lib/watchStore', () => ({ listWatches: async () => ({ watches: m.watches, available: true }) }))
vi.mock('@/lib/submissionStore', () => ({ submitListingCreate: m.submit }))
vi.mock('@/lib/kosherListRun', async (real) => ({ ...(await real<typeof import('./kosherListRun')>()), askGoogleIfOpen: m.google }))

const { suggestRefuahHospitals } = await import('./refuahSuggestRun')
const { REFUAH_WATCH_NAME } = await import('./refuahWatch')
const { refuahPageUrl } = await import('./refuahMatch')

const general = { _id: 'gen1', name: 'Springfield General Hospital', formattedAddress: '1 Main St, Springfield, PA 19000, USA', latitude: 40.01, longitude: -75 }
const county = { _id: 'cty1', name: 'County Memorial Hospital', formattedAddress: '9 Oak Ave, Springfield, PA 19000, USA', latitude: 40.2, longitude: -75 }
const records: Record<string, unknown> = {
  gen1: { _id: 'gen1', name: general.name, liaisons: [{ name: 'Bikur Cholim of Springfield', phone1: '555-201-1000' }], services: [{ type: 'pantry', name: 'Kosher pantry', info: 'Third floor' }] },
  cty1: { _id: 'cty1', name: county.name, liaisons: [], services: [] },
}
/** Refuah's data service: its list near a point, and one hospital's record. */
const refuah = (list: unknown[]) =>
  (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { path: string; args: { id?: string } }
    return new Response(JSON.stringify({ status: 'success', value: body.path === 'hospitals:list' ? list : records[body.args.id ?? ''] ?? null }))
  }) as typeof fetch

beforeEach(() => {
  vi.clearAllMocks()
  m.categories = [{ id: 'hospital', kind: 'listing', detailFields: [{ key: 'bikur_cholim', type: 'contacts', label: 'Bikur cholim help', holds: 'bikurCholim', sections: [] }] }]
  m.rows = []
  m.watches = []
  m.earlier = []
  m.google.mockResolvedValue({ closed: false, line: 'Google: open (as "Springfield General Hospital").', placeId: 'place-1' })
})

// The user, Dec 25: the hospitals suggested on live "didn't put in the
// refuah link": it was in the card's note, and the page's field was empty.
describe('a suggested hospital’s own page on Refuah', () => {
  const link = { key: 'r', type: 'url', label: 'A link', linkInDetails: true }
  const site = { key: 'w', type: 'url', label: 'Website' }
  const help = { key: 'bikur_cholim', type: 'contacts', label: 'Bikur cholim help', holds: 'bikurCholim', sections: [] }

  it('goes in the field the page’s hospitals keep theirs in', async () => {
    m.categories = [{ id: 'hospital', kind: 'listing', detailFields: [site, { key: 'other', type: 'url', label: 'Another' }, help] }]
    m.rows = [{ id: 'h1', name: 'Made-up Hospital', category: 'hospital', status: 'approved', address: '5 Far Rd, Elsewhere, PA', lat: 41, lng: -76, details: { w: 'https://madeup.example', other: 'https://refuah.com/hospitals/abcdefghij0123456789abcd?q=Made-up' } }]
    await suggestRefuahHospitals('philly', { fetcher: refuah([general]) })
    expect((m.submit.mock.calls[0][1] as { details: Record<string, unknown> }).details).toMatchObject({ other: refuahPageUrl('gen1') })
    expect((m.submit.mock.calls[0][1] as { details: Record<string, unknown> }).details.w).toBeUndefined()
  })

  it('or, with no hospital yet, in the page’s one link shown as a line in the listing', async () => {
    m.categories = [{ id: 'hospital', kind: 'listing', detailFields: [site, link, help] }]
    await suggestRefuahHospitals('philly', { fetcher: refuah([general]) })
    expect((m.submit.mock.calls[0][1] as { details: Record<string, unknown> }).details.r).toBe(refuahPageUrl('gen1'))
  })

  it('and nowhere when the page has two such links: not guessed', async () => {
    m.categories = [{ id: 'hospital', kind: 'listing', detailFields: [link, { ...link, key: 'r2' }, help] }]
    await suggestRefuahHospitals('philly', { fetcher: refuah([general]) })
    expect(Object.keys((m.submit.mock.calls[0][1] as { details: Record<string, unknown> }).details).sort()).toEqual(['bikur_cholim', 'placeId'])
  })
})

describe('suggestRefuahHospitals', () => {
  it('puts each hospital Refuah has and the guide lacks in the queue, with Refuah’s help and Google’s place', async () => {
    const got = await suggestRefuahHospitals('philly', { fetcher: refuah([county, general]) })
    expect(got.ok && got.suggested.map((s) => [s.name, s.contacts])).toEqual([['Springfield General Hospital', 2], ['County Memorial Hospital', 0]])
    expect(m.submit).toHaveBeenCalledTimes(2)
    const [community, payload, note] = m.submit.mock.calls[0] as [string, { category: string; name: string; address: string; details: Record<string, unknown>; geo: unknown; submittedBy: { name: string } }, string]
    expect(community).toBe('philly')
    expect(payload).toMatchObject({ category: 'hospital', name: 'Springfield General Hospital', address: general.formattedAddress, geo: { lat: 40.01, lng: -75 }, submittedBy: { name: REFUAH_WATCH_NAME } })
    expect(payload.details.placeId).toBe('place-1')
    expect((payload.details.bikur_cholim as { name: string; section: string; source: string }[]).map((e) => [e.section, e.source])).toEqual([['liaisons', 'Refuah'], ['pantry', 'Refuah']])
    expect(note).toBe(`On Refuah: ${refuahPageUrl('gen1')}. Refuah has 2 contacts for it. Google: open (as "Springfield General Hospital").`)
    // No link field on this page: nothing invented for one.
    expect(Object.keys(payload.details).sort()).toEqual(['bikur_cholim', 'placeId'])
    // One Refuah has nothing for is still suggested, and says so.
    expect(m.submit.mock.calls[1][2]).toContain('Refuah lists it, with no help recorded yet.')
  })

  it('suggests nothing the guide has, nothing suggested before, and nothing Google says has closed', async () => {
    m.rows = [{ id: 'g', name: 'Springfield General', geo: { lat: 40.0101, lng: -75 } }]
    m.earlier = [{ status: 'rejected', payload: { name: 'County Memorial Hospital', category: 'hospital' }, submitted_by: { name: REFUAH_WATCH_NAME } }]
    expect(await suggestRefuahHospitals('philly', { fetcher: refuah([county, general]) })).toEqual({ ok: true, suggested: [], left: 0 })
    m.rows = []
    m.earlier = []
    m.google.mockResolvedValue({ closed: true, line: 'Google: permanently closed.' })
    expect(await suggestRefuahHospitals('philly', { fetcher: refuah([general]) })).toEqual({ ok: true, suggested: [], left: 0 })
    expect(m.submit).not.toHaveBeenCalled()
  })

  it('files nothing and asks Google nothing on a dry run, and says what it would suggest', async () => {
    const got = await suggestRefuahHospitals('philly', { dry: true, fetcher: refuah([general]) })
    expect(got.ok && got.suggested.map((s) => s.name)).toEqual(['Springfield General Hospital'])
    expect(m.submit).not.toHaveBeenCalled()
    expect(m.google).not.toHaveBeenCalled()
  })

  it('does nothing on a community with no bikur cholim page, or with hospitals turned off', async () => {
    m.categories = [{ id: 'hospital', kind: 'listing', detailFields: [{ key: 'website', type: 'url', label: 'Website' }] }]
    expect(await suggestRefuahHospitals('philly', { fetcher: refuah([general]) })).toEqual({ ok: true, suggested: [], left: 0 })
  })

  it('takes a few at a time, and says how many are left', async () => {
    const got = await suggestRefuahHospitals('philly', { dry: true, most: 1, fetcher: refuah([county, general]) })
    expect(got.ok && [got.suggested.length, got.left]).toEqual([1, 1])
  })
})

// The user, Dec 27: "I'm intrigued that the delaware hospital got spelled wrong. how is that possible if it's connected to google".
describe('a suggested hospital’s name', () => {
  const misspelt = { ...general, name: 'Springfield Genral Hospital' }
  it('is Google’s when Google found the place it is tied to', async () => {
    m.google.mockResolvedValue({ closed: false, line: 'Google: open (as "Springfield General Hospital").', placeId: 'place-1', name: 'Springfield General Hospital' })
    await suggestRefuahHospitals('philly', { fetcher: refuah([misspelt]) })
    expect((m.submit.mock.calls[0][1] as { name: string }).name).toBe('Springfield General Hospital')
  })

  it('is Refuah’s when Google didn’t find it, or tied it to no place', async () => {
    m.google.mockResolvedValue({ closed: false, line: 'Google: couldn’t find it.' })
    await suggestRefuahHospitals('philly', { fetcher: refuah([misspelt]) })
    expect((m.submit.mock.calls[0][1] as { name: string }).name).toBe('Springfield Genral Hospital')
  })

  it('one suggested before under Google’s name isn’t suggested again under Refuah’s', async () => {
    // An id as Refuah's are: twenty letters and digits or more.
    const id = 'abcdefghij0123456789abcd'
    records[id] = { ...(records.gen1 as object), _id: id }
    m.earlier = [{ status: 'rejected', submitted_by: { name: REFUAH_WATCH_NAME }, payload: { category: 'hospital', name: 'Springfield General Hospital', source: { original: `On Refuah: ${refuahPageUrl(id)}. Refuah has 2 contacts for it.` } } }]
    await suggestRefuahHospitals('philly', { fetcher: refuah([{ ...misspelt, _id: id }]) })
    expect(m.submit).not.toHaveBeenCalled()
  })
})
