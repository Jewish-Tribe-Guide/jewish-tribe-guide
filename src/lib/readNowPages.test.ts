import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReadingMemo } from './readingMemo'

// The Add box's reading of a place's own pages (readPageNow). Its site and
// the AI are stood in for: what is checked here is what it keeps of a page.
const m = vi.hoisted(() => ({
  searchHoursPages: vi.fn(),
  readListingPage: vi.fn(),
  readPageFor: vi.fn(),
}))
vi.mock('./hoursJobRun', () => ({ searchHoursPages: m.searchHoursPages }))
vi.mock('./renderPage', () => ({ pageRenderer: () => ({ render: null, close: async () => {} }) }))
vi.mock('./listingPageRun', async (real) => ({ ...(await real<typeof import('./listingPageRun')>()), readListingPage: m.readListingPage, readPageFor: m.readPageFor }))

const { readPageNow } = await import('./readNow')
const { makeCategory } = await import('@/test/providerFixtures')

const shuls = makeCategory({
  id: 'synagogue',
  label: 'Synagogue',
  detailFields: [
    { key: 'website', label: 'Website', type: 'url' },
    { key: 'minyanim', label: 'Davening Times', type: 'minyanim' },
  ],
})
const draft = { name: 'Made-up Shul', address: '12 Elm St', phone: '', details: { website: 'https://madeupshul.example/' } }
const where = { timezone: 'America/New_York', mapCenter: { lat: 40, lng: -75 } }
const opts = { apiKey: 'k', communityName: 'Made-up City', where: where as never }

beforeEach(() => {
  vi.clearAllMocks()
  m.searchHoursPages.mockResolvedValue({ found: [{ url: 'https://madeupshul.example/davening' }, { url: 'https://madeupshul.example/about' }] })
  m.readListingPage.mockImplementation(async (url: string) => ({ url, text: `the words of ${url}`, pdf: null }))
})

// Dec 28: the nightly watch remembers what it read and gives the same
// words the same reading. The Add box asked once and kept nothing, so the
// watch's first reading of a new place's page started from nothing.
describe('what the Add box keeps of a page it read', () => {
  it('reads with a memory and keeps what that held with the page that gave something', async () => {
    m.readPageFor.mockImplementation(async (_l: unknown, _c: unknown, _r: unknown, source: { url: string }, o: { memo?: ReadingMemo }) => {
      // The reader keeps its answer under the words it was asked.
      o.memo?.keep(['asked of', source.url], 'model', '', { kind: 'schedule', times: [] })
      return source.url.endsWith('/davening') ? { read: ['Shacharis Sun 8:00 AM'], proposal: { submission: { details: { minyanim: [{ id: 'm1' }] } } } } : { read: [], proposal: null }
    })
    const got = await readPageNow(shuls, draft, null, opts)
    expect(got.state).toBe('done')
    const pages = (got as { pages: { url: string; hash?: string; readings?: Record<string, unknown> }[] }).pages
    // Every read was given a memory to keep in, of the kind that asks once: an admin checks this reading.
    expect(m.readPageFor.mock.calls.every((c) => (c[4] as { memo?: ReadingMemo }).memo?.once === true)).toBe(true)
    const davening = pages.find((p) => p.url.endsWith('/davening'))!
    expect(davening.hash).toMatch(/^[a-f0-9]{64}$/)
    expect(Object.values(davening.readings ?? {})).toEqual([{ kind: 'schedule', times: [] }])
    // A page that gave nothing has no baseline, so nothing to remember: it is read afresh on its first night.
    expect(pages.find((p) => p.url.endsWith('/about'))).toEqual({ url: 'https://madeupshul.example/about', job: 'times' })
  })

  it('each page’s memory is its own: one page’s answers aren’t kept under another', async () => {
    m.readPageFor.mockImplementation(async (_l: unknown, _c: unknown, _r: unknown, source: { url: string }, o: { memo?: ReadingMemo }) => {
      o.memo?.keep(['asked of', source.url], 'model', '', { of: source.url })
      return { read: ['x'], proposal: { submission: { details: { minyanim: [{ id: source.url }] } } } }
    })
    const got = await readPageNow(shuls, draft, null, opts)
    const pages = (got as { pages: { url: string; readings?: Record<string, unknown> }[] }).pages
    for (const p of pages) expect(Object.values(p.readings ?? {})).toEqual([{ of: p.url }])
  })
})
