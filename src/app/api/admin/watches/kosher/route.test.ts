import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Watch } from '@/lib/watches'
import { makeCategory } from '@/test/providerFixtures'

const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  listWatches: vi.fn(),
  getListReads: vi.fn(),
  rows: {} as Record<string, unknown[]>,
  filters: [] as [string, string, unknown][],
  jobFindings: vi.fn(),
  listCategories: vi.fn(),
  listApprovedResources: vi.fn(),
  listResourcesForAdmin: vi.fn(),
  single: {} as Record<string, unknown>,
  submitListingUpdate: vi.fn(),
  submitListingDelete: vi.fn(),
  approveSubmission: vi.fn(),
  rejectSubmission: vi.fn(),
  revalidatePublicContent: vi.fn(),
}))
vi.mock('@/lib/watchFindingStore', () => ({ jobFindings: m.jobFindings }))
vi.mock('@/lib/categoryStore', () => ({ listCategories: m.listCategories }))
// The listings come from the read every Watches job shares; it is a
// community's, whatever the categories (the route keeps the kosher ones).
vi.mock('@/lib/resourceStore', () => ({
  listApprovedResources: m.listApprovedResources,
  listResourcesForAdmin: (community: string) => (m.listResourcesForAdmin(community), Promise.resolve(m.rows.resource ?? [])),
}))
vi.mock('@/lib/submissionStore', () => ({
  submitListingUpdate: m.submitListingUpdate,
  submitListingDelete: m.submitListingDelete,
  approveSubmission: m.approveSubmission,
  approveOwn: (filed: { id: string }, ...rest: unknown[]) => m.approveSubmission(filed.id, ...rest),
  rejectSubmission: m.rejectSubmission,
}))
vi.mock('@/lib/revalidateContent', () => ({ revalidatePublicContent: m.revalidatePublicContent }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: () => 'philly', resolveCommunity: async () => ({ slug: 'philly' }) }))
vi.mock('@/lib/watchStore', () => ({ listWatches: m.listWatches, getListReads: m.getListReads }))
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: (table: string) => {
      let name = ''
      const q = {
        select: () => q,
        in: () => q,
        eq: (col: string, v: unknown) => {
          m.filters.push([table, col, v])
          if (col === 'submitted_by->>name') name = String(v)
          return q
        },
        maybeSingle: async () => ({ data: m.single[table] ?? null, error: null }),
        order: () => q,
        range: () => q,
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: m.rows[table === 'submission' ? name || 'submission' : table] ?? [], error: null }).then(ok),
      }
      return q
    },
  }),
}))

const { GET, POST } = await import('./route')
// How a list's watch signs its cards (placeListWatch.ts's listWatchName).
const KEYSTONE_WATCH_NAME = 'Keystone-K list (automated)'

const req = () => new Request('http://x/api/admin/watches/kosher')
const w = (over: Partial<Watch>) => ({ id: 'w1', communityId: 'philly', kind: 'website', active: true, createdBy: null, lastCheck: null, ...over }) as Watch
// Each list a row on the one list reader, named for its certifier.
const KEYSTONE = w({ id: 'k', url: 'https://keystone-k.org/establishments/', createdBy: 'place list', label: 'Keystone-K', lastCheck: { list: { listed: 2 } } as never })
const IKC = w({ id: 'm', url: 'https://www.mekorhabracha.org/center-city', createdBy: 'place list', label: 'IKC' })
const KCL = w({ id: 'c', url: 'https://www.kclkashrus.org/', createdBy: 'place list', label: 'KCL' })

const judah = {
  id: '0b6c4c1e-2f55-4a8e-9d57-3b7f0d6f4a21',
  status: 'approved',
  category: 'restaurant',
  name: 'Judah Grille',
  address: null,
  phone: null,
  anchor_id: 'community',
  distance: null,
  details: { kosherCert: ['IKC'], t: ['Meat'] },
}
// A place as a list's last read keeps it on its watch.
const judahRow = { name: 'Judah Grille', link: 'https://www.mekorhabracha.org/center-city/judah-grille', food_types: ['Meat'] }
beforeEach(() => {
  vi.clearAllMocks()
  m.filters = []
  m.rows = { resource: [judah] }
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
  m.listWatches.mockResolvedValue({ watches: [KEYSTONE, IKC], available: true })
  m.getListReads.mockResolvedValue(new Map([['m', { updated: null, entries: [judahRow] }]]))
  m.jobFindings.mockResolvedValue({ findings: [], decided: new Map() })
  // The Food page the lists are checked against (by kind, item 68).
  // The kosher watch covers pages with a Hechsher field, so the grocery's
  // left out (tracker 111).
  m.listCategories.mockResolvedValue([RESTAURANT, makeCategory({ id: 'grocery' })])
  m.single = {}
  m.submitListingUpdate.mockResolvedValue({ id: 'filed' })
  m.submitListingDelete.mockResolvedValue({ id: 'filed' })
})

// As dev's restaurants are set up (Oct 22).
const RESTAURANT = makeCategory({
  id: 'restaurant',
  detailFields: [
    { key: 's', label: 'Short Description', type: 'text', renderAs: 'row' },
    { key: 't', label: 'Food Type', type: 'select', renderAs: 'badge', options: ['Meat', 'Dairy', 'Parve'].map((v) => ({ label: v, value: v })) },
    { key: 'kosherCert', label: 'Kosher Certification', type: 'select', renderAs: 'badge', multiSelect: true, caveat: { flagField: 'kosherPartial', noteField: 'kosherNote' }, options: ['IKC', 'Keystone-K', 'KCL', 'OU'].map((v) => ({ label: v, value: v })) },
    { key: 'kosherPartial', label: 'Everything here is kosher', type: 'boolean', renderAs: 'hidden' },
    { key: 'kosherNote', label: 'What isn’t kosher?', type: 'textarea', renderAs: 'hidden' },
    { key: 'foodType', label: 'Store Type', type: 'select', renderAs: 'badge', options: ['Restaurant', 'Bakery'].map((v) => ({ label: v, value: v })) },
    { key: 'k', label: 'Kosher Certification URL', type: 'url', renderAs: 'row' },
  ],
} as never)

describe('GET /api/admin/watches/kosher', () => {
  it('refuses anyone who isn’t this community’s admin', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await GET(req())).status).toBe(401)
    expect(m.listWatches).not.toHaveBeenCalled()
  })

  // Dec 30: the lists are the community's own rows on the one list reader,
  // whoever's they are. Until then three were looked for, Keystone-K's by
  // a kind its moved row no longer had (so it was never found), and
  // Mekor Habracha's and KCL's were read afresh on every visit.
  it('says each list the community has, by its certifier, with how many places its last read kept', async () => {
    m.listWatches.mockResolvedValue({ watches: [KEYSTONE, IKC, KCL, w({ id: 'site', url: 'https://bzbi.org/worship/' })], available: true })
    const body = await (await GET(req())).json()
    expect(body.lists).toEqual([
      // Not read with its places kept yet: the count its last read gave.
      expect.objectContaining({ list: 'k', name: 'Keystone-K’s list', url: 'https://keystone-k.org/establishments/', entries: 2, error: null, watch: expect.objectContaining({ id: 'k' }) }),
      expect.objectContaining({ list: 'm', name: 'IKC’s list', entries: 1, error: null }),
      expect.objectContaining({ list: 'c', name: 'KCL’s list', entries: null, error: null }),
    ])
  })

  it('asks nothing outside: a place is on a list as the list’s last read kept it', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch')
    m.rows = { resource: [judah, { ...judah, id: 'gb', name: 'Gelbstein’s Bakery', details: { kosherCert: ['OU', 'KCL'] } }, { ...judah, id: 'x', name: 'Corner Cafe', details: { kosherCert: ['Keystone-K'] } }] }
    m.listWatches.mockResolvedValue({ watches: [KEYSTONE, IKC, KCL], available: true })
    m.getListReads.mockResolvedValue(new Map([['m', { updated: null, entries: [judahRow] }], ['c', { updated: null, entries: [{ name: 'Gelbstein’s Bakery' }, { name: 'Judah Grille' }] }]]))
    const body = await (await GET(req())).json()
    expect(fetched).not.toHaveBeenCalled()
    expect(body.places.map((p: { name: string; on: { list: string }[] }) => [p.name, p.on.map((o) => o.list)])).toEqual([
      // Says Keystone-K, whose list has no places kept yet.
      ['Corner Cafe', []],
      ['Gelbstein’s Bakery', ['c']],
      // On KCL's list by name too, and doesn't say KCL: not confirmed by it.
      ['Judah Grille', ['m']],
    ])
    expect(body.places[2].on[0]).toMatchObject({ who: 'IKC', url: judahRow.link, says: 'Meat' })
    expect(body.counts).toMatchObject({ checked: 2, toCheck: 0, notListed: 1, didntLoad: 0 })
    fetched.mockRestore()
  })

  it('a list whose latest run failed says why, beside the places its last good read kept', async () => {
    m.listWatches.mockResolvedValue({ watches: [KEYSTONE, { ...IKC, failingSince: '2026-10-22T10:00:00Z', lastError: 'The list answered 503' }], available: true })
    const body = await (await GET(req())).json()
    expect(body.lists[1]).toMatchObject({ list: 'm', entries: 1, error: 'The list answered 503' })
    expect(body.places[0].on.map((o: { list: string }) => o.list)).toEqual(['m'])
    expect(body.counts).toMatchObject({ didntLoad: 1 })
  })

  it('each food place, with a link to its listing, and no difference of this page’s own making', async () => {
    const body = await (await GET(req())).json()
    expect(body.places).toEqual([expect.objectContaining({ name: 'Judah Grille', href: '/philly/restaurant/judah-grille-0b6c4c', certs: ['IKC'], levels: ['Meat'] })])
    expect(body).not.toHaveProperty('newPlaces')
  })

  // Step 6: what the lists' reads filed waits beside the place, to compare.
  it('each list’s card beside its place; a new place’s, and one whose place is gone, on their own', async () => {
    const f = (id: string, over: object) => ({ id, operation: 'update', targetId: null, name: '', lines: [], ...over })
    const mine = f('f1', { targetId: judah.id })
    const fresh = f('f2', { operation: 'create', name: 'Holy Bagel' })
    const stray = f('f3', { targetId: 'not-in-food' })
    m.jobFindings.mockResolvedValue({ findings: [mine, fresh, stray], decided: new Map() })
    const body = await (await GET(req())).json()
    expect(body.places[0]).toMatchObject({ findings: [mine], waiting: 1 })
    expect(body.others).toEqual([fresh, stray])
    // Judah, Holy Bagel and the stray one.
    expect(body.counts.toCheck).toBe(3)
    expect(m.jobFindings).toHaveBeenCalledWith('philly', 'kosher', expect.anything(), expect.anything())
    expect(await m.jobFindings.mock.calls[0][2]).toEqual([expect.objectContaining({ id: 'restaurant' }), expect.objectContaining({ id: 'grocery' })])
  })

  it('a paused list names nothing, and a community with no list has none offered', async () => {
    m.listWatches.mockResolvedValue({ watches: [{ ...IKC, active: false }], available: true })
    const paused = await (await GET(req())).json()
    expect(paused.lists.map((l: { list: string }) => l.list)).toEqual(['m'])
    expect(paused.places[0].on).toEqual([])
    m.listWatches.mockResolvedValue({ watches: [], available: true })
    expect((await (await GET(req())).json()).lists).toEqual([])
  })

  it('reads only this community’s listings and suggestions', async () => {
    m.jobFindings.mockResolvedValue({ findings: [{ id: 'f1', operation: 'update', targetId: judah.id, name: '', lines: [] }], decided: new Map() })
    await GET(req())
    expect(m.filters.filter(([, col]) => col === 'community_id').map(([, , v]) => v)).toEqual(['philly'])
    expect(m.listResourcesForAdmin.mock.calls).toEqual([['philly']])
  })
})

describe('GET /api/admin/watches/kosher — each place’s Kosher box', () => {
  it('the food categories, each place’s box as it is, and what each card would make it', async () => {
    m.listCategories.mockResolvedValue([RESTAURANT, makeCategory({ id: 'shul' })])
    m.rows.resource = [{ ...judah, details: { ...judah.details, s: 'Steaks' } }]
    m.rows.submission = [
      { id: 'f1', payload: { details: { kosherCert: ['IKC', 'Keystone-K'], t: ['Meat'] } } },
      { id: 'f2', payload: { name: 'Holy Bagel', address: '1 Bagel Way', category: 'restaurant', details: { kosherCert: ['Keystone-K'] } } },
    ]
    const update = { id: 'f1', operation: 'update', targetId: judah.id, name: '', lines: [] }
    const create = { id: 'f2', operation: 'create', targetId: null, name: 'Holy Bagel', lines: [] }
    m.jobFindings.mockResolvedValue({ findings: [update, create], decided: new Map() })
    const body = await (await GET(req())).json()
    expect(body.categories.map((c: { id: string }) => c.id)).toEqual(['restaurant'])
    // The box's own fields, not the listing's description.
    expect(body.places[0].box).toEqual({ kosherCert: ['IKC'], t: ['Meat'] })
    expect(body.places[0].findings[0].values).toEqual({ kosherCert: ['IKC', 'Keystone-K'], t: ['Meat'] })
    expect(body.others[0]).toMatchObject({ values: { kosherCert: ['Keystone-K'] }, address: '1 Bagel Way', category: 'restaurant' })
  })

  it('?item= is one food place’s listing and category, for Edit', async () => {
    m.listCategories.mockResolvedValue([RESTAURANT, makeCategory({ id: 'shul' })])
    m.listApprovedResources.mockResolvedValue([{ id: judah.id, category: 'restaurant', name: 'Judah Grille' }, { id: '1b6c4c1e-2f55-4a8e-9d57-3b7f0d6f4a21', category: 'shul' }])
    const one = (id: string) => GET(new Request(`http://x/api/admin/watches/kosher?item=${id}`))
    const body = await (await one(judah.id)).json()
    expect(body).toMatchObject({ ok: true, item: { name: 'Judah Grille' }, category: { id: 'restaurant' } })
    expect((await one('1b6c4c1e-2f55-4a8e-9d57-3b7f0d6f4a21')).status).toBe(404)
    expect((await one('nope')).status).toBe(400)
    expect(m.listWatches).not.toHaveBeenCalled()
  })
})

describe('POST /api/admin/watches/kosher', () => {
  const FINDING = 'a1b2c3d4-0000-4000-8000-000000000001'
  const post = (body: object) => POST(new Request('http://x/api/admin/watches/kosher', { method: 'POST', body: JSON.stringify(body) }))
  const row = { ...judah, details: { kosherCert: ['Keystone-K'], t: ['Meat'], s: 'Steaks' } }
  const NEAR = `Not on Keystone-K's list.\nThe list does have "Judah Grill & Bar" (https://keystone-k.org/kosher/judah-grill-bar/). The same business under a new name?`
  const finding = (over: object = {}) => ({ id: FINDING, operation: 'delete', target_id: judah.id, payload: {}, note: NEAR, status: 'pending', submitted_by: { name: KEYSTONE_WATCH_NAME }, ...over })
  beforeEach(() => {
    m.listCategories.mockResolvedValue([RESTAURANT])
    m.single = { resource: row, submission: finding() }
  })
  const savedAs = () => m.submitListingUpdate.mock.calls[0]

  it('refuses anyone who isn’t this community’s admin, and anything it doesn’t know', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(401)
    m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
    expect((await post({ action: 'approve', id: FINDING })).status).toBe(400)
    expect((await post({ action: 'archive', id: 'nope' })).status).toBe(400)
    expect(m.approveSubmission).not.toHaveBeenCalled()
  })

  it('only a finding of one of the lists’, still waiting', async () => {
    m.single.submission = finding({ submitted_by: { name: 'Someone' } })
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(409)
    m.single.submission = finding({ status: 'rejected' })
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(409)
    m.single.submission = null
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(409)
    expect(m.approveSubmission).not.toHaveBeenCalled()
    expect(m.revalidatePublicContent).not.toHaveBeenCalled()
  })

  it('renamed: the list’s name and page, filed as the list’s, approved; the removal closes', async () => {
    expect((await post({ action: 'renamed', id: FINDING })).status).toBe(200)
    const [community, id, payload, , by] = savedAs()
    expect([community, id, by]).toEqual(['philly', judah.id, { name: KEYSTONE_WATCH_NAME }])
    expect(payload).toMatchObject({ name: 'Judah Grill & Bar', details: { ...row.details, k: 'https://keystone-k.org/kosher/judah-grill-bar/' } })
    expect(m.approveSubmission).toHaveBeenCalledWith('filed', 'philly', 'me@x.co')
    expect(m.rejectSubmission).toHaveBeenCalledWith(FINDING, 'philly', 'me@x.co')
    expect(m.revalidatePublicContent).toHaveBeenCalled()
  })

  it('renamed with no near name in its note is refused', async () => {
    m.single.submission = finding({ note: 'Not on Keystone-K’s list.' })
    expect((await post({ action: 'renamed', id: FINDING })).status).toBe(400)
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
  })

  it('archive: a removal is approved as it is', async () => {
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(200)
    expect(m.approveSubmission).toHaveBeenCalledWith(FINDING, 'philly', 'me@x.co')
    expect(m.submitListingDelete).not.toHaveBeenCalled()
    expect(m.rejectSubmission).not.toHaveBeenCalled()
  })

  it('archive: an edit leaving no hechsher files a removal as the list’s, and closes', async () => {
    const MEKOR_WATCH_NAME = 'Mekor Habracha list (automated)'
    m.single.submission = finding({ operation: 'update', note: 'IKC dropped it.', submitted_by: { name: MEKOR_WATCH_NAME } })
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(200)
    expect(m.submitListingDelete).toHaveBeenCalledWith('philly', judah.id, 'IKC dropped it.', { name: MEKOR_WATCH_NAME })
    expect(m.approveSubmission).toHaveBeenCalledWith('filed', 'philly', 'me@x.co')
    expect(m.rejectSubmission).toHaveBeenCalledWith(FINDING, 'philly', 'me@x.co')
  })

  // Nov 21, the save survey: the archive is on before the finding closes.
  // A close that fails is said, not answered as a failure, and archiving
  // again (the place now archived) closes it rather than a 404 for ever.
  it('archive: a finding that won’t close leaves the place archived, and archiving again closes it', async () => {
    m.single.submission = finding({ operation: 'update', note: 'IKC dropped it.' })
    m.rejectSubmission.mockRejectedValueOnce(new Error('timeout'))
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(200)
    m.single.resource = { ...row, status: 'archived' }
    vi.clearAllMocks()
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(200)
    expect(m.submitListingDelete).not.toHaveBeenCalled()
    expect(m.rejectSubmission).toHaveBeenCalledWith(FINDING, 'philly', 'me@x.co')
  })

  it('a place not archived and not in the guide is still not found', async () => {
    m.single.resource = { ...row, status: 'pending' }
    expect((await post({ action: 'archive', id: FINDING })).status).toBe(404)
    m.single.resource = { ...row, status: 'archived' }
    expect((await post({ action: 'edit', id: FINDING, details: {} })).status).toBe(404)
    expect(m.rejectSubmission).not.toHaveBeenCalled()
  })

  it('edit on a removal: only the Kosher box’s fields, onto the listing as it is', async () => {
    expect((await post({ action: 'edit', id: FINDING, details: { kosherCert: ['IKC'], k: null, s: 'Hacked', name: 'x' } })).status).toBe(200)
    expect(savedAs()[2].details).toEqual({ kosherCert: ['IKC'], t: ['Meat'], s: 'Steaks', k: null })
    expect(m.rejectSubmission).toHaveBeenCalledWith(FINDING, 'philly', 'me@x.co')
    m.single.submission = finding({ operation: 'update' })
    expect((await post({ action: 'edit', id: FINDING, details: {} })).status).toBe(400)
  })

  // Oct 25 (the user): "A new place the guide archived has no way to bring
  // it back."
})
