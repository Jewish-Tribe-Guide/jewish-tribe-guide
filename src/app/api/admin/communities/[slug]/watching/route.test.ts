import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ getAdminUser: vi.fn(), communityWatching: vi.fn(), setWatching: vi.fn(), revalidatePublicContent: vi.fn() }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUser: m.getAdminUser, getAdminUserForCommunity: vi.fn() }))
vi.mock('@/lib/revalidateContent', () => ({ revalidatePublicContent: m.revalidatePublicContent }))
vi.mock('@/lib/communityStore', () => ({ resolveCommunity: async (slug: string) => ({ slug: slug === 'nowhere' ? 'philly' : slug }), communitySlugFromRequest: () => 'philly' }))
vi.mock('@/lib/jobSwitch', () => ({ communityWatching: m.communityWatching, setWatching: m.setWatching }))
vi.mock('@/lib/serverError', () => ({ reportServerError: vi.fn() }))

const { GET, POST } = await import('./route')
const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) })
const post = (slug: string, body: unknown) => POST(new Request(`http://x/api/admin/communities/${slug}/watching`, { method: 'POST', body: JSON.stringify(body) }) as never, ctx(slug))
const list = [{ id: 'google', name: 'Basic information', on: true }]

beforeEach(() => {
  vi.resetAllMocks()
  m.getAdminUser.mockResolvedValue({ email: 'owner@x.co' })
  m.communityWatching.mockResolvedValue(list)
  m.setWatching.mockResolvedValue(true)
})

describe('/api/admin/communities/:slug/watching', () => {
  it('lists a community’s watches for the site owner', async () => {
    expect(await (await GET(new Request('http://x') as never, ctx('ues'))).json()).toEqual({ ok: true, watching: list })
    expect(m.communityWatching).toHaveBeenCalledWith('ues')
  })

  it('turns one off or on, and answers with the list after', async () => {
    expect(await (await post('ues', { id: 'google', on: false })).json()).toEqual({ ok: true, watching: list })
    expect(m.setWatching).toHaveBeenCalledWith('ues', 'google', false)
    // Nothing a visitor's page shows changes.
    expect(m.revalidatePublicContent).not.toHaveBeenCalled()
  })

  it('is the site owner’s alone', async () => {
    m.getAdminUser.mockResolvedValue(null)
    expect((await GET(new Request('http://x') as never, ctx('ues'))).status).toBe(401)
    expect((await post('ues', { id: 'google', on: false })).status).toBe(401)
    expect(m.setWatching).not.toHaveBeenCalled()
  })

  it('refuses a community there isn’t, a watch there isn’t, and a body that says nothing', async () => {
    expect((await post('nowhere', { id: 'google', on: false })).status).toBe(404)
    expect((await post('ues', { id: 'google' })).status).toBe(400)
    m.setWatching.mockResolvedValue(false)
    expect((await post('ues', { id: 'nope', on: true })).status).toBe(400)
  })
})
