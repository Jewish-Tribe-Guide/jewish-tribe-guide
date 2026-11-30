import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ getAdminUserForCommunity: vi.fn(), resolveCommunity: vi.fn() }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({
  communitySlugFromRequest: (r: Request) => new URL(r.url).searchParams.get('community'),
  resolveCommunity: m.resolveCommunity,
}))

const route = await import('./route')
const url = 'http://x/api/admin/community-email?community=newtown'

beforeEach(() => {
  vi.resetAllMocks()
  m.resolveCommunity.mockResolvedValue({ slug: 'newtown' })
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
})
afterEach(() => vi.unstubAllEnvs())

describe('GET /api/admin/community-email (Nov 29: just the site’s own address)', () => {
  it('answers with this community’s address on the site’s domain', async () => {
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', 'guide.example')
    const res = await route.GET(new Request(url))
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ ok: true, email: 'newtown@guide.example' })
  })

  it('none without the domain: there’s no Gmail to fall back on', async () => {
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', '')
    expect(await (await route.GET(new Request(url))).json()).toEqual({ ok: true, email: null })
  })

  it('is for this community’s admins only', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await route.GET(new Request(url))).status).toBe(401)
  })

  it('can’t be saved any more', () => {
    expect('POST' in route).toBe(false)
  })
})
