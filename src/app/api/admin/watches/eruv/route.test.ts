import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ERUV_WEBSITE_CREATOR } from '@/lib/eruvWebsite'

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  eruvim: [] as unknown[],
  watches: [] as unknown[],
  findings: [] as unknown[],
  jobFindings: vi.fn(),
  addWatch: vi.fn(),
  runAndRecord: vi.fn(),
}))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.admin }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: () => 'philly', resolveCommunity: async () => ({ slug: 'philly', timezone: 'America/New_York' }) }))
vi.mock('@/lib/eruvStore', () => ({ listEruvimForAdmin: async () => ({ available: true, eruvim: m.eruvim }) }))
vi.mock('@/lib/watchStore', () => ({ listWatches: async () => ({ available: true, watches: m.watches }), addWatch: m.addWatch }))
vi.mock('@/lib/watchRunner', () => ({ runAndRecord: m.runAndRecord }))
vi.mock('@/lib/categoryStore', () => ({ listCategoriesUncached: async () => [{ id: 'eruvin', kind: 'eruv' }] }))
vi.mock('@/lib/watchFindingStore', () => ({ jobFindings: m.jobFindings }))

const { GET, POST } = await import('./route')
const req = () => new Request('http://x/api/admin/watches/eruv')

beforeEach(() => {
  vi.clearAllMocks()
  m.jobFindings.mockImplementation(async () => ({ findings: m.findings, decided: new Map() }))
  m.admin.mockResolvedValue({ email: 'admin@example.org' })
})

// Tracker 110 (Nov 30): what its website says is a suggestion on its
// listing, read as every job's findings are.
it('every eruv, what its website says waiting on its listing, and only its websites’ watches', async () => {
  m.eruvim = [{ id: 'lower-merion', name: 'Lower Merion Eruv' }]
  m.watches = [
    { id: 'w1', url: 'https://lowermerioneruv.org/', createdBy: ERUV_WEBSITE_CREATOR },
    { id: 'w2', url: 'https://shul.org/', createdBy: 'listing pages' },
  ]
  m.findings = [{ id: 's1', targetId: 'lower-merion', at: '2026-10-22T10:00:00Z', lines: [{ key: 'hotline' }], section: 'contact' }]
  const body = await (await GET(req())).json()
  expect(body).toEqual({
    ok: true,
    available: true,
    timezone: 'America/New_York',
    eruvim: m.eruvim,
    findings: m.findings,
    watches: [m.watches[0]],
  })
  expect(m.jobFindings).toHaveBeenCalledWith('philly', 'eruv', expect.anything())
  expect(await m.jobFindings.mock.calls[0][2]).toEqual([{ id: 'eruvin', kind: 'eruv' }])
})

it('is for admins only', async () => {
  m.admin.mockResolvedValue(null)
  expect((await GET(req())).status).toBe(401)
})

// Oct 22: an eruv's Details said nowhere where they're read from until the
// daily run gave its website a watch; Read them now gives it one.
describe("POST { action: 'read' }", () => {
  const post = (body: unknown) => POST(new Request('http://x/api/admin/watches/eruv', { method: 'POST', body: JSON.stringify(body) }))
  const LM = { id: 'lower-merion', name: 'Lower Merion Eruv', website: 'https://lowermerioneruv.org/' }
  const own = { id: 'w1', url: 'https://lowermerioneruv.org/', createdBy: ERUV_WEBSITE_CREATOR, active: true }

  beforeEach(() => {
    m.eruvim = [LM]
    m.runAndRecord.mockImplementation(async (w: object) => ({ watch: { ...w, lastOkAt: '2026-10-22T12:00:00Z' } }))
  })

  it('gives its website its watch, then reads it', async () => {
    m.watches = []
    m.addWatch.mockResolvedValue(own)
    const body = await (await post({ action: 'read', id: 'lower-merion' })).json()
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: 'https://lowermerioneruv.org/', resourceId: null, label: 'Lower Merion Eruv’s website', createdBy: ERUV_WEBSITE_CREATOR })
    expect(m.runAndRecord).toHaveBeenCalledWith(own)
    expect(body).toEqual({ ok: true, watch: { ...own, lastOkAt: '2026-10-22T12:00:00Z' } })
  })

  it('reads the one it has; a paused one isn’t read', async () => {
    m.watches = [own]
    await post({ action: 'read', id: 'lower-merion' })
    expect(m.addWatch).not.toHaveBeenCalled()
    expect(m.runAndRecord).toHaveBeenCalledWith(own)
    m.runAndRecord.mockClear()
    m.watches = [{ ...own, active: false }]
    expect(await (await post({ action: 'read', id: 'lower-merion' })).json()).toEqual({ ok: true, watch: { ...own, active: false } })
    expect(m.runAndRecord).not.toHaveBeenCalled()
  })

  it('none for an eruv with no website, or one another watch reads', async () => {
    m.eruvim = [{ ...LM, website: null }]
    expect((await post({ action: 'read', id: 'lower-merion' })).status).toBe(400)
    m.eruvim = [LM]
    m.watches = [{ id: 'w9', url: 'https://lowermerioneruv.org/', createdBy: null, active: true }]
    expect((await post({ action: 'read', id: 'lower-merion' })).status).toBe(400)
    expect(m.addWatch).not.toHaveBeenCalled()
    expect(m.runAndRecord).not.toHaveBeenCalled()
  })

  it('is for admins only', async () => {
    m.admin.mockResolvedValue(null)
    expect((await post({ action: 'read', id: 'lower-merion' })).status).toBe(401)
  })
})
