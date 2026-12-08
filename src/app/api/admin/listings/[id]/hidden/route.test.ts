import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  revalidate: vi.fn(),
  row: vi.fn(),
  set: vi.fn(),
  arrives: vi.fn(async () => {}),
}))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.admin }))
vi.mock('@/lib/communityStore', () => ({ resolveCommunity: async () => ({ slug: 'philly' }), communitySlugFromRequest: () => 'philly' }))
vi.mock('@/lib/revalidateContent', () => ({ revalidatePublicContent: m.revalidate }))
vi.mock('@/lib/resourceStore', () => ({ getResourceRowById: m.row, setResourceHidden: m.set }))
vi.mock('@/lib/changesStore', () => ({ arrivesNow: m.arrives }))

import { PUT } from './route'

const ctx = { params: Promise.resolve({ id: 'L1' }) } as never
const put = (body: unknown) => PUT(new Request('http://x/api', { method: 'PUT', body: JSON.stringify(body) }) as never, ctx)
const HIDDEN_AT = '2026-12-08T12:00:00Z'

beforeEach(() => {
  vi.clearAllMocks()
  m.admin.mockResolvedValue({ email: 'a@b.org' })
  m.row.mockResolvedValue({ id: 'L1', status: 'approved', hidden_at: null })
  m.set.mockImplementation(async (_id: string, _c: string, hidden: boolean) => ({ id: 'L1', hidden_at: hidden ? HIDDEN_AT : null }))
})

describe('/api/admin/listings/:id/hidden', () => {
  it('refuses anyone who isn’t an admin, and changes nothing', async () => {
    m.admin.mockResolvedValue(null)
    expect((await put({ hidden: true })).status).toBe(401)
    expect(m.set).not.toHaveBeenCalled()
  })

  it('wants a yes or no', async () => {
    expect((await put({ hidden: 'yes' })).status).toBe(400)
    expect((await put({})).status).toBe(400)
    expect(m.set).not.toHaveBeenCalled()
  })

  it('hides a place in its own community and drops the cache', async () => {
    const res = await put({ hidden: true })
    expect(await res.json()).toEqual({ ok: true, hidden: true })
    expect(m.row).toHaveBeenCalledWith('L1', 'philly')
    expect(m.set).toHaveBeenCalledWith('L1', 'philly', true)
    expect(m.arrives).not.toHaveBeenCalled()
    expect(m.revalidate).toHaveBeenCalledOnce()
  })

  // An archived place has Bring back; a missing one, nothing to switch.
  it('won’t switch an archived place or one that isn’t there', async () => {
    m.row.mockResolvedValueOnce({ id: 'L1', status: 'archived', hidden_at: null })
    expect((await put({ hidden: true })).status).toBe(404)
    m.row.mockResolvedValueOnce(null)
    expect((await put({ hidden: false })).status).toBe(404)
    expect(m.set).not.toHaveBeenCalled()
  })

  it('putting a hidden place back may be its arrival (arrivesNow decides)', async () => {
    m.row.mockResolvedValue({ id: 'L1', status: 'approved', hidden_at: HIDDEN_AT })
    expect(await (await put({ hidden: false })).json()).toEqual({ ok: true, hidden: false })
    expect(m.arrives).toHaveBeenCalledWith('philly', 'L1', HIDDEN_AT)
  })
})
