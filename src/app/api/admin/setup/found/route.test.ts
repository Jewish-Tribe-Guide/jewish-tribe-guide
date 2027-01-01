import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'

const m = vi.hoisted(() => ({
  user: vi.fn(), pending: vi.fn(), approve: vi.fn(), withdraw: vi.fn(), city: vi.fn(), start: vi.fn(), watches: vi.fn(), removeWatch: vi.fn(), drop: vi.fn(), keep: vi.fn(), sync: vi.fn(), after: [] as (() => unknown)[],
}))
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (f: () => unknown) => void m.after.push(f) }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.user }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: (r: Request) => new URL(r.url).searchParams.get('community'), resolveCommunity: async () => ({ slug: 'new', region: 'Memphis' }) }))
vi.mock('@/lib/submissionStore', () => ({ listPendingSubmissions: m.pending, approveSubmission: m.approve, withdrawSubmissions: m.withdraw }))
vi.mock('@/lib/citySetupStore', () => ({ readCitySetup: m.city }))
vi.mock('@/lib/cityFinderStart', () => ({ startFinding: m.start }))
vi.mock('@/lib/categoryStore', () => ({ listCategoriesUncached: async () => [makeCategory({ id: 'food', pluralLabel: 'Food' })] }))
vi.mock('@/lib/resourceStore', () => ({ listResourcesForAdmin: async () => [] }))
vi.mock('@/lib/watchStore', () => ({ listWatches: m.watches, removeWatch: m.removeWatch }))
vi.mock('@/lib/placeListAdd', () => ({ dropCertifier: m.drop }))
vi.mock('@/lib/afterApproval', () => ({ keepSourcesRead: m.keep, syncApprovedListing: m.sync }))
vi.mock('@/lib/walkRouteJob', () => ({ runWalkRoutesAfterChange: vi.fn() }))
vi.mock('@/lib/revalidateContent', () => ({ revalidatePublicContent: vi.fn() }))

const { GET, POST } = await import('./route')
const LIST = 'https://vaad.example/list'
const found = (id: string, setup: object = { from: 'Vaad', list: LIST }) => ({ id, payload: { name: id, category: 'food', details: {}, setup } })
const sent = { id: 'sent', payload: { name: 'sent', category: 'food', details: {} } }
const get = (q = '') => GET(new Request(`http://x/api/admin/setup/found?community=new${q}`))
const post = (body: unknown) => POST(new Request('http://x/api/admin/setup/found?community=new', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  m.after.length = 0
  m.user.mockResolvedValue({ email: 'a@x.co' })
  m.pending.mockResolvedValue([found('b'), found('a'), sent])
  m.city.mockResolvedValue({ finding: { step: 'done', shuls: [], noSite: [], lists: [], mikvahs: [], failed: [] }, finishedAt: '2026-12-31', busyUntil: null })
  m.approve.mockImplementation(async (id: string) => ({ id, operation: 'create', target_id: `r-${id}`, payload: {} }))
  m.withdraw.mockImplementation(async (_c: string, ids: string[]) => ids)
  m.watches.mockResolvedValue({ watches: [{ id: 'w1', url: LIST, resourceId: null }, { id: 'w2', url: 'https://other.example', resourceId: null }] })
})

describe('GET', () => {
  it('only what was found, by name', async () => {
    const r = await (await get()).json()
    expect(r.rows.map((x: { id: string }) => x.id)).toEqual(['a', 'b'])
    expect(r).toMatchObject({ finding: false, looked: true, city: 'Memphis' })
  })
  it('one that isn’t a found place can’t be opened here', async () => {
    expect((await get('&id=sent')).status).toBe(404)
    expect((await get('&id=a')).status).toBe(200)
  })
  it('takes up a finder that was cut off, and not one at work', async () => {
    m.city.mockResolvedValue({ finding: { step: 'shuls', shuls: [], noSite: [], lists: [], mikvahs: [], failed: [] }, finishedAt: null, busyUntil: new Date(Date.now() + 60_000).toISOString() })
    await get()
    expect(m.after).toHaveLength(0)
    m.city.mockResolvedValue({ finding: { step: 'shuls', shuls: [], noSite: [], lists: [], mikvahs: [], failed: [] }, finishedAt: null, busyUntil: new Date(Date.now() - 60_000).toISOString() })
    await get()
    await m.after[0]()
    expect(m.start).toHaveBeenCalledWith('http://x', 'new')
  })
  it('is for this community’s admins only', async () => {
    m.user.mockResolvedValue(null)
    expect((await get()).status).toBe(401)
  })
})

describe('POST', () => {
  it('adds the ticked ones, with their sources and Google’s facts after', async () => {
    expect(await (await post({ add: ['a'] })).json()).toEqual({ ok: true, added: ['a'], failed: [] })
    expect(m.approve).toHaveBeenCalledWith('a', 'new', 'a@x.co')
    for (const f of m.after) await f()
    expect(m.sync).toHaveBeenCalledWith('new', 'r-a')
    expect(m.keep).toHaveBeenCalled()
  })
  it('never approves a suggestion that wasn’t found here', async () => {
    await post({ add: ['sent'] })
    expect(m.approve).not.toHaveBeenCalled()
  })
  it('says which couldn’t be added, and adds the rest', async () => {
    m.approve.mockImplementationOnce(async () => {
      throw new Error('no address')
    })
    const r = await (await post({ add: ['a', 'b'] })).json()
    expect(r.added).toHaveLength(1)
    expect(r.failed).toHaveLength(1)
  })
  it('not our certifier: that list’s places taken back, the list read no more, and no other list touched', async () => {
    m.pending.mockResolvedValue([found('a'), found('k', { from: 'KCL', list: 'https://other.example' }), sent])
    expect(await (await post({ notOurs: LIST })).json()).toEqual({ ok: true, taken: 1 })
    expect(m.withdraw).toHaveBeenCalledWith('new', ['a'])
    expect(m.removeWatch.mock.calls).toEqual([['new', 'w1']])
    expect(m.drop).toHaveBeenCalledWith('new', 'Vaad', expect.any(Function))
  })
})
