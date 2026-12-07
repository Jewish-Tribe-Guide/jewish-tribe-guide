import { beforeEach, describe, expect, it, vi } from 'vitest'

// The shuls' and eruvs' emails, for a place's own page. Since Nov 29 that is
// all it answers: no Gmail script, key or web app.
const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  resolveCommunity: vi.fn(),
  listWatches: vi.fn(),
  loadListings: vi.fn(),
  listApprovedResources: vi.fn(),
  listCategories: vi.fn(),
}))
vi.mock('@/lib/resourceStore', () => ({ listApprovedResources: m.listApprovedResources }))
vi.mock('@/lib/categoryStore', () => ({ listCategories: m.listCategories }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({
  communitySlugFromRequest: (r: Request) => new URL(r.url).searchParams.get('community'),
  resolveCommunity: m.resolveCommunity,
}))
vi.mock('@/lib/watchStore', () => ({ listWatches: m.listWatches }))
vi.mock('@/lib/listingReads', () => ({ loadListings: m.loadListings }))

const route = await import('./route')
const req = () => new Request('http://x/api/admin/watches/newsletters?community=riverton')

beforeEach(() => {
  vi.resetAllMocks()
  m.resolveCommunity.mockResolvedValue({ slug: 'riverton' })
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
  m.listWatches.mockResolvedValue({ watches: [], available: true })
  m.loadListings.mockResolvedValue({ readsOf: () => null, nameOf: () => null, siteGap: () => null, placePage: () => null })
  m.listApprovedResources.mockResolvedValue([{ id: 'mekor', name: 'Mekor Habracha', category: 'synagogue', website: 'https://mekor.org' }])
  m.listCategories.mockResolvedValue([{ id: 'synagogue', label: 'Shuls' }])
})

describe('GET /api/admin/watches/newsletters', () => {
  it('is for this community’s admins alone', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await route.GET(req())).status).toBe(401)
    expect(m.listWatches).not.toHaveBeenCalled()
  })

  it('answers with the newsletters only', async () => {
    const res = await route.GET(req())
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ ok: true, newsletters: [], senders: [] })
    expect('POST' in route).toBe(false)
  })
  // To do's card for each new newsletter (board N1, Dec 7), with the place
  // its address's domain names, by its category's label.
  it('lists the senders waiting for a place, with a guess', async () => {
    const email = { subject: 'Shabbos', from: 'Office <office@mekor.org>', at: '2026-12-07T10:00:00.000Z', receivedId: 'r', count: 1, since: '2026-12-07T10:00:00.000Z' }
    m.listWatches.mockResolvedValue({
      watches: [{ id: 'w1', url: 'mailto:office@mekor.org', resourceId: null, label: 'Office', active: false, createdBy: 'shul newsletters', lastCheck: { email } }],
      available: true,
    })
    const body = await (await route.GET(req())).json()
    expect(body.senders).toEqual([{ watchId: 'w1', label: 'Office', address: 'office@mekor.org', email, guess: { id: 'mekor', name: 'Mekor Habracha', category: 'Shuls' } }])
    // The picker's places come with it, without their websites.
    expect(body.places).toContainEqual({ id: 'mekor', name: 'Mekor Habracha', category: 'Shuls' })
  })
})
