import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ERUV_WEBSITE_CREATOR, ERUV_WEBSITE_WATCH_NAME, eruvWebsiteUrl } from './eruvWebsite'

const m = vi.hoisted(() => ({
  eruvim: [] as unknown[],
  watches: [] as unknown[],
  earlier: [] as unknown[],
  fields: [] as unknown[],
  submitListingUpdate: vi.fn(),
  replacePendingSuggestion: vi.fn(),
  addWatch: vi.fn(),
  removeWatch: vi.fn(),
}))
vi.mock('@/lib/eruvStore', () => ({ listEruvimForAdmin: async () => ({ available: true, eruvim: m.eruvim }) }))
vi.mock('@/lib/watchStore', () => ({ listWatches: async () => ({ available: true, watches: m.watches }), addWatch: m.addWatch, removeWatch: m.removeWatch }))
vi.mock('@/lib/submissionStore', () => ({ submitListingUpdate: m.submitListingUpdate, replacePendingSuggestion: m.replacePendingSuggestion }))
vi.mock('@/lib/resourceStore', async (real) => ({
  ...(await real<typeof import('@/lib/resourceStore')>()),
  getResourceRowById: async (id: string) =>
    id === LISTING.id ? { ...LISTING_ROW } : null,
}))
vi.mock('@/lib/email', () => ({}))
vi.mock('@/lib/categoryStore', () => ({
  listCategoriesUncached: async () => [
    {
      id: 'eruvin',
      kind: 'listing',
      label: 'Eruv',
      pluralLabel: 'Eruvin',
      detailFields: m.fields,
    },
  ],
}))
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        in: () => q,
        order: () => q,
        range: () => q,
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: table === 'community' ? [{ slug: 'philly' }] : m.earlier, error: null }).then(ok),
      }
      return q
    },
  }),
}))

const { runEruvWebsiteWatch, syncEruvWebsiteWatches } = await import('./eruvWebsiteRun')
const { validatedDuring } = await import('./validatedDuring')

const URL_ = 'https://lowermerioneruv.org/'
// The listing the eruv is.
const LISTING = { id: 'lower-merion' }
const LISTING_ROW = {
  id: 'lower-merion',
  community_id: 'philly',
  category: 'eruvin',
  name: 'Lower Merion Eruv',
  status: 'approved',
  address: null,
  phone: null,
  details: { covers: 'Bala Cynwyd', website: 'lowermerioneruv.org', hotline: '(610) 664-5626, option 3' },
}
const FIELDS = [
  { key: 'covers', label: 'Where it goes', type: 'textarea' },
  { key: 'website', label: 'Website', type: 'url' },
  { key: 'hotline', label: 'Hotline', type: 'tel' },
  { key: 'alertsUrl', label: 'Email alerts', type: 'url' },
]
const LOWER_MERION = { id: 'lower-merion', category: 'eruvin', name: 'Lower Merion Eruv', website: 'lowermerioneruv.org', hotline: '(610) 664-5626, option 3', alertsUrl: null }
const words = 'The Lower Merion eruv is checked every week by our volunteers. '.repeat(5)
const site = (body: string) => (async () => new Response(`<html><body><p>${words}</p>${body}</body></html>`, { status: 200 })) as unknown as typeof fetch
const NEW_NUMBER = site('Eruv hotline: (610) 555-0199')

beforeEach(() => {
  m.eruvim = [LOWER_MERION]
  m.watches = []
  m.earlier = []
  m.fields = FIELDS
  vi.clearAllMocks()
  m.submitListingUpdate.mockResolvedValue({})
  m.replacePendingSuggestion.mockResolvedValue(true)
  m.addWatch.mockResolvedValue({})
})

describe('reading an eruv’s website', () => {
  // The website is an address an admin saved: only the public internet is
  // read (the health sweep, Nov 20).
  it('by default, an address that isn’t the public internet isn’t read', async () => {
    const inside = 'http://169.254.169.254/latest/'
    m.eruvim = [{ ...LOWER_MERION, website: inside }]
    const sent = vi.fn(async () => new Response(`<p>${words}</p>`))
    vi.stubGlobal('fetch', sent)
    try {
      expect(await runEruvWebsiteWatch('philly', eruvWebsiteUrl(inside)!)).toEqual({ ok: false, error: 'Couldn’t reach the page (Not a public web address)' })
      expect(sent).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  // Tracker 110 (Nov 30): on the eruv's listing, its Contact box, so To do
  // opens it on the shared place screen as any watch's.
  it('files what differs as a suggestion on the eruv’s listing, its Contact box', async () => {
    const out = await runEruvWebsiteWatch('philly', URL_, NEW_NUMBER)
    expect(out).toMatchObject({ ok: true, filed: 1, check: { what: 'details', result: 'differs', queue: 'filed', differences: ['Lower Merion Eruv: Hotline (610) 664-5626, option 3 → (610) 555-0199'] } })
    expect(m.submitListingUpdate).toHaveBeenCalledWith(
      'philly',
      'lower-merion',
      expect.objectContaining({
        category: 'eruvin',
        name: 'Lower Merion Eruv',
        details: expect.objectContaining({ hotline: '(610) 555-0199', covers: 'Bala Cynwyd' }),
        source: { readBy: 'automatic', from: 'Lower Merion Eruv’s website', named: 'Lower Merion Eruv', note: `From its website: ${URL_}`, section: { section: 'contact', keys: ['hotline'] } },
      }),
      `From its website: ${URL_}`,
      { name: ERUV_WEBSITE_WATCH_NAME },
    )
  })

  // Tracker 110 (Nov 30): no fixed eruv keys. The number goes in its page's
  // phone field, whatever an admin keyed or named it, and an earlier one
  // filed there is known again.
  it('files the number in its page’s phone field, whatever it is keyed', async () => {
    m.fields = [{ key: 'covers', label: 'Where it goes', type: 'textarea' }, { key: 'website', label: 'Website', type: 'url' }, { key: 'line', label: 'Call for the status', type: 'tel' }]
    expect(await runEruvWebsiteWatch('philly', URL_, NEW_NUMBER)).toMatchObject({ filed: 1 })
    const sent = m.submitListingUpdate.mock.calls[0][2]
    expect(sent.details).toMatchObject({ line: '(610) 555-0199' })
    expect(sent.details).not.toHaveProperty('hotline')
    expect(sent.source.section.keys).toEqual(['line'])
    m.earlier = [{ id: 's1', status: 'pending', target_id: 'lower-merion', payload: { details: { line: '(610) 555-0199' } } }]
    expect(await runEruvWebsiteWatch('philly', URL_, NEW_NUMBER)).toMatchObject({ filed: 0, check: { queue: 'waiting' } })
  })

  it('agrees, and files nothing, when the page has its number', async () => {
    const out = await runEruvWebsiteWatch('philly', URL_, site('Call (610) 664-5626'))
    expect(out).toMatchObject({ ok: true, filed: 0, check: { result: 'agrees', read: ['Hotline: (610) 664-5626, option 3'], queue: null } })
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
  })

  // Activity (the user, Nov 17): what the page shows as we have it was
  // validated, though an eruv keeps no date for it; what differs wasn't.
  it('notes the eruv for the night when its page shows the same number, not when it differs', async () => {
    const same = await validatedDuring(() => runEruvWebsiteWatch('philly', URL_, site('Call (610) 664-5626')))
    expect(same.validated).toEqual([{ id: 'lower-merion', boxes: ['hotline'] }])
    const differs = await validatedDuring(() => runEruvWebsiteWatch('philly', URL_, NEW_NUMBER))
    expect(differs.validated).toEqual([])
  })

  it('never files the same reading twice: waiting, or decided before', async () => {
    const filed = { details: { hotline: '(610) 555-0199', alertsUrl: null } }
    m.earlier = [{ id: 's1', status: 'pending', target_id: 'lower-merion', payload: filed }]
    expect(await runEruvWebsiteWatch('philly', URL_, NEW_NUMBER)).toMatchObject({ filed: 0, check: { queue: 'waiting' } })
    m.earlier = [{ id: 's1', status: 'rejected', target_id: 'lower-merion', payload: filed }]
    expect(await runEruvWebsiteWatch('philly', URL_, NEW_NUMBER)).toMatchObject({ filed: 0, check: { queue: 'before' } })
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
  })

  it('a newer reading takes the place of one still waiting', async () => {
    m.earlier = [{ id: 's1', status: 'pending', target_id: 'lower-merion', payload: { details: { hotline: '(610) 555-0100', alertsUrl: null } } }]
    expect(await runEruvWebsiteWatch('philly', URL_, NEW_NUMBER)).toMatchObject({ filed: 1, check: { queue: 'filed' } })
    expect(m.replacePendingSuggestion).toHaveBeenCalledWith('philly', 's1', expect.objectContaining({ details: expect.objectContaining({ hotline: '(610) 555-0199' }) }), `From its website: ${URL_}`)
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
  })

  it('fails, saying why, when no eruv has the website or the page is empty', async () => {
    expect(await runEruvWebsiteWatch('philly', 'https://elsewhere.org/', NEW_NUMBER)).toEqual({ ok: false, error: 'No eruv in the guide has this website any more' })
    const empty = (async () => new Response('<html></html>')) as unknown as typeof fetch
    expect(await runEruvWebsiteWatch('philly', URL_, empty)).toMatchObject({ ok: false, error: expect.stringContaining('nearly empty') })
  })
})

it('gives each eruv’s website its watch, and takes away one no eruv has', async () => {
  m.watches = [{ id: 'w-gone', url: 'https://gone.org/', createdBy: ERUV_WEBSITE_CREATOR }]
  expect(await syncEruvWebsiteWatches()).toEqual([{ community: 'philly', added: 1, removed: 1 }])
  expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: URL_, resourceId: null, label: 'Lower Merion Eruv’s website', createdBy: ERUV_WEBSITE_CREATOR })
  expect(m.removeWatch).toHaveBeenCalledWith('philly', 'w-gone')
})

// Nov 18 review: eruv website watches were still added for a community
// that had turned eruvs off.
it('adds and takes away nothing for a community that turned eruvs off', async () => {
  m.watches = [{ id: 'w-gone', url: 'https://gone.org/', createdBy: ERUV_WEBSITE_CREATOR }, { id: 'off', url: 'https://guide.invalid/job-off/eruvs', createdBy: 'job off' }]
  expect(await syncEruvWebsiteWatches()).toEqual([])
  expect(m.addWatch).not.toHaveBeenCalled()
  expect(m.removeWatch).not.toHaveBeenCalled()
})
