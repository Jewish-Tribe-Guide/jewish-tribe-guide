import { beforeEach, describe, expect, it, vi } from 'vitest'

// The shuls' and eruvs' emails, for a place's own page. Since Nov 29 that is
// all it answers: no Gmail script, key or web app.
const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  resolveCommunity: vi.fn(),
  listWatches: vi.fn(),
  loadListings: vi.fn(),
}))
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
    expect(await res.json()).toEqual({ ok: true, newsletters: [] })
    expect('POST' in route).toBe(false)
  })
})
