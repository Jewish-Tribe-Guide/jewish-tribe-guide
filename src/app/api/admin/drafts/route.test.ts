import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  revalidatePublicContent: vi.fn(),
  submitListingCreate: vi.fn(),
  listPendingSubmissions: vi.fn(),
  listResourcesForAdmin: vi.fn(),
  findGiven: vi.fn(),
  fillDraft: vi.fn(),
  close: vi.fn(async () => {}),
  canAskGoogle: vi.fn(),
  afterCallbacks: [] as Array<() => unknown>,
}))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => void m.afterCallbacks.push(fn) }))
vi.mock('@/lib/revalidateContent', () => ({ revalidatePublicContent: m.revalidatePublicContent }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({ resolveCommunity: async () => ({ slug: 'philly', name: 'Philly' }), communitySlugFromRequest: () => 'philly' }))
vi.mock('@/lib/categoryStore', () => ({ listCategoriesUncached: async () => [{ id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 'website', type: 'url', label: 'Website' }, { key: 's', type: 'text', label: 'Short' }] }] }))
vi.mock('@/lib/resourceStore', () => ({ listResourcesForAdmin: m.listResourcesForAdmin }))
vi.mock('@/lib/submissionStore', () => ({ submitListingCreate: m.submitListingCreate, listPendingSubmissions: m.listPendingSubmissions }))
vi.mock('@/lib/googlePlaces', () => ({ canAskGoogle: m.canAskGoogle }))
vi.mock('@/lib/rateLimit', () => ({ enforceRateLimit: async () => null }))
vi.mock('@/lib/serverError', () => ({ reportServerError: vi.fn() }))
vi.mock('@/lib/placeDraftRun', () => ({ findGiven: m.findGiven, fillDraft: m.fillDraft, draftReach: () => ({ close: m.close }) }))

const { GET, POST } = await import('./route')
const send = (body: unknown) => POST(new Request('http://x/api/admin/drafts', { method: 'POST', body: JSON.stringify(body) }))
const category = { id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 's', type: 'text', label: 'Short' }] }
const found = { given: 'Made-up Grill', how: 'name', kind: 'food', category, name: 'Made-up Grill', address: '4 Oak Ave', phone: '', website: null, place: null, home: null }

beforeEach(() => {
  vi.resetAllMocks()
  m.afterCallbacks.length = 0
  vi.stubEnv('OPENAI_API_KEY', 'test-key')
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'admin@x.co' })
  m.canAskGoogle.mockReturnValue(true)
  m.close.mockResolvedValue(undefined)
  m.listPendingSubmissions.mockResolvedValue([])
  m.listResourcesForAdmin.mockResolvedValue([
    { id: 'l1', name: 'Made-up Deli', status: 'approved', category: 'restaurant', details: { verifiedPlaceId: 'p1', website: 'https://deli.example/', s: 'Deli sandwiches' } },
    { id: 'l2', name: 'Refused Place', status: 'rejected', category: 'restaurant', details: { placeId: 'p2' } },
  ])
})

describe('POST /api/admin/drafts', () => {
  it('answers at once with what it found, and files the filled draft to To do after', async () => {
    m.findGiven.mockResolvedValue({ ok: true, found })
    m.fillDraft.mockResolvedValue({ name: 'Made-up Grill', draft: { given: 'Made-up Grill' } })
    expect(await (await send({ given: ' Made-up Grill ' })).json()).toEqual({ ok: true, state: 'reading', name: 'Made-up Grill', address: '4 Oak Ave', page: 'Food' })
    expect(m.submitListingCreate).not.toHaveBeenCalled()
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.submitListingCreate).toHaveBeenCalledWith('philly', { name: 'Made-up Grill', draft: { given: 'Made-up Grill' } })
    expect(m.close).toHaveBeenCalledTimes(1)
    // A waiting place changes nothing a visitor sees.
    expect(m.revalidatePublicContent).not.toHaveBeenCalled()
  })

  it('tells the finder what the guide has and what is waiting, by Google’s place and website; a refused place is neither', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'listed', name: 'Made-up Deli', id: 'l1' })
    m.listPendingSubmissions.mockResolvedValue([
      { id: 's1', operation: 'create', target_type: 'listing', payload: { name: 'Waiting Cafe', category: 'restaurant', details: { placeId: 'p9', website: 'https://cafe.example/' } } },
      { id: 's2', operation: 'update', target_type: 'listing', payload: { name: 'An edit', category: 'restaurant', details: {} } },
    ])
    expect(await (await send({ given: 'deli.example', page: 'restaurant' })).json()).toEqual({ ok: true, state: 'listed', name: 'Made-up Deli', id: 'l1' })
    const where = m.findGiven.mock.calls[0][1]
    expect(where.listed).toEqual([{ id: 'l1', name: 'Made-up Deli', placeId: 'p1', website: 'https://deli.example/' }])
    expect(where.waiting).toEqual([{ id: 's1', name: 'Waiting Cafe', placeId: 'p9', website: 'https://cafe.example/' }])
    expect(where.page).toBe('restaurant')
    expect(m.afterCallbacks).toHaveLength(0)
    expect(m.close).toHaveBeenCalledTimes(1)
  })

  it('gives the description reader what people wrote here', async () => {
    m.findGiven.mockResolvedValue({ ok: true, found })
    m.fillDraft.mockResolvedValue({ name: 'x' })
    await send({ given: 'Made-up Grill' })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.fillDraft.mock.calls[0][1].shortExamples).toBe('- Made-up Deli: Deli sandwiches')
  })

  it('a reading that fails still files what Google gave', async () => {
    m.findGiven.mockResolvedValue({ ok: true, found })
    m.fillDraft.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ name: 'Made-up Grill', draft: { given: 'x', sources: {}, look: [{ key: 'website', label: 'Website', why: 'It wouldn’t open, so nothing was read from it', kind: 'doubt' }, { key: 's', label: 'Short', why: 'Its website wouldn’t open', kind: 'blank' }] } })
    await send({ given: 'Made-up Grill' })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    const filed = m.submitListingCreate.mock.calls[0][1]
    expect(filed.draft.look.map((l: { why: string }) => l.why)).toEqual(['Reading it took too long, so nothing was read from it', 'Its website took too long to read'])
    // The second pass opens no page.
    expect(await m.fillDraft.mock.calls[1][2].open('https://x.example/')).toBeNull()
  })

  it('refuses nothing given, a signed-out caller, and a server with no readers', async () => {
    expect((await send({ given: '  ' })).status).toBe(400)
    m.canAskGoogle.mockReturnValue(false)
    expect((await send({ given: 'x' })).status).toBe(503)
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await send({ given: 'x' })).status).toBe(401)
    expect(m.findGiven).not.toHaveBeenCalled()
  })
})

describe('GET /api/admin/drafts', () => {
  it('lists the drafts waiting in To do, and no other new place', async () => {
    m.listPendingSubmissions.mockResolvedValue([
      { id: 's1', operation: 'create', created_at: '2026-12-24T10:00:00Z', payload: { name: 'Made-up Grill', draft: { given: 'madeupgrill.example', sources: {}, look: [{ key: 's', label: 'Short', why: 'x', kind: 'blank' }] } } },
      { id: 's2', operation: 'create', created_at: '2026-12-24T10:00:00Z', payload: { name: 'A visitor’s place' } },
    ])
    expect(await (await GET(new Request('http://x/api/admin/drafts'))).json()).toEqual({ ok: true, drafts: [{ id: 's1', given: 'madeupgrill.example', name: 'Made-up Grill', look: 1, at: '2026-12-24T10:00:00Z' }] })
  })
})
