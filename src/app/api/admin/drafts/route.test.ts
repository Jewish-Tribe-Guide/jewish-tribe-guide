import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  revalidatePublicContent: vi.fn(),
  submitListingCreate: vi.fn(),
  listPendingSubmissions: vi.fn(),
  listResourcesForAdmin: vi.fn(),
  findGiven: vi.fn(),
  lookAtGiven: vi.fn(),
  fillDraft: vi.fn(),
  close: vi.fn(async () => {}),
  canAskGoogle: vi.fn(),
  withCertifier: vi.fn(),
  updateCategory: vi.fn(),
  listCategoriesUncached: vi.fn(),
  listWatches: vi.fn(),
  addWatch: vi.fn(),
  runAndRecord: vi.fn(),
  removeWatch: vi.fn(),
  previewEventsSource: vi.fn(),
  afterCallbacks: [] as Array<() => unknown>,
}))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => void m.afterCallbacks.push(fn) }))
vi.mock('@/lib/revalidateContent', () => ({ revalidatePublicContent: m.revalidatePublicContent }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({ resolveCommunity: async () => ({ slug: 'philly', name: 'Philly' }), communitySlugFromRequest: () => 'philly' }))
vi.mock('@/lib/categoryStore', () => ({ updateCategory: m.updateCategory, listCategoriesUncached: m.listCategoriesUncached }))
vi.mock('@/lib/resourceStore', () => ({ listResourcesForAdmin: m.listResourcesForAdmin }))
vi.mock('@/lib/submissionStore', () => ({ submitListingCreate: m.submitListingCreate, listPendingSubmissions: m.listPendingSubmissions }))
vi.mock('@/lib/googlePlaces', () => ({ canAskGoogle: m.canAskGoogle }))
vi.mock('@/lib/rateLimit', () => ({ enforceRateLimit: async () => null }))
vi.mock('@/lib/serverError', () => ({ reportServerError: vi.fn() }))
vi.mock('@/lib/placeListDraft', () => ({ withCertifier: m.withCertifier }))
vi.mock('@/lib/watchStore', () => ({ listWatches: m.listWatches, addWatch: m.addWatch, removeWatch: m.removeWatch }))
vi.mock('@/lib/placeListRun', () => ({ NO_PLACES_READ: 'Read no places from this list; its page may have changed. Nothing filed.' }))
vi.mock('@/lib/watchRunner', () => ({ runAndRecord: m.runAndRecord }))
vi.mock('@/lib/eventsRun', () => ({ previewEventsSource: m.previewEventsSource }))
vi.mock('@/lib/placeDraftRun', () => ({ findGiven: m.findGiven, lookAtGiven: m.lookAtGiven, fillDraft: m.fillDraft, draftReach: () => ({ close: m.close, open: vi.fn() }) }))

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
  m.listCategoriesUncached.mockResolvedValue([{ id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 'website', type: 'url', label: 'Website' }, { key: 's', type: 'text', label: 'Short' }] }])
  m.withCertifier.mockReturnValue([])
  m.close.mockResolvedValue(undefined)
  m.listPendingSubmissions.mockResolvedValue([])
  m.listWatches.mockResolvedValue({ available: true, watches: [] })
  m.addWatch.mockResolvedValue({ id: 'w-new' })
  m.runAndRecord.mockResolvedValue({ outcome: { ok: true, filed: 0 } })
  m.previewEventsSource.mockResolvedValue({ ok: true, title: 'Made-up Shul’s calendar', kind: 'calendar', found: 4 })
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

  // Board M2 (Dec 24): what it's taken for, before it's sent.
  it('a look says what a thing would be taken for, and finds, files and reads nothing', async () => {
    m.lookAtGiven.mockResolvedValue({ kind: 'list', name: 'Made-up Vaad', about: 40 })
    expect(await (await send({ given: 'vaad.example/list', look: true })).json()).toEqual({ ok: true, look: { kind: 'list', name: 'Made-up Vaad', about: 40 } })
    expect(m.lookAtGiven.mock.calls[0][0]).toBe('vaad.example/list')
    expect(m.findGiven).not.toHaveBeenCalled()
    expect(m.listResourcesForAdmin).not.toHaveBeenCalled()
    expect(m.afterCallbacks).toHaveLength(0)
    expect(m.submitListingCreate).not.toHaveBeenCalled()
    expect(m.close).toHaveBeenCalledTimes(1)
  })

  it('tells the finder what the guide has and what is waiting, by Google’s place and website; a refused place is neither', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'listed', name: 'Made-up Deli', id: 'l1' })
    m.listPendingSubmissions.mockResolvedValue([
      { id: 's1', operation: 'create', target_type: 'listing', payload: { name: 'Waiting Cafe', category: 'restaurant', details: { placeId: 'p9', website: 'https://cafe.example/' } } },
      { id: 's2', operation: 'update', target_type: 'listing', payload: { name: 'An edit', category: 'restaurant', details: {} } },
    ])
    expect(await (await send({ given: 'deli.example', page: 'restaurant' })).json()).toEqual({ ok: true, state: 'listed', name: 'Made-up Deli', id: 'l1' })
    const where = m.findGiven.mock.calls[0][1]
    expect(where.listed).toEqual([expect.objectContaining({ id: 'l1', name: 'Made-up Deli', placeId: 'p1', website: 'https://deli.example/' })])
    expect(where.waiting).toEqual([expect.objectContaining({ id: 's1', name: 'Waiting Cafe', placeId: 'p9', website: 'https://cafe.example/' })])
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

describe('POST /api/admin/drafts: a list or a calendar', () => {
  const home = { url: 'https://vaad.example/list', body: '<p>list</p>' }

  // Dec 24: until now such a list was read once here and never again:
  // nothing was saved, so it wasn't under Lists and no night read it.
  it('a list that isn’t a certifier’s is kept as one, and its owner made no choice', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'places', name: 'Made-up Kosher Federation', home: { url: 'https://fed.example/shuls', body: '' } })
    expect(await (await send({ given: 'fed.example/shuls' })).json()).toMatchObject({ state: 'list', name: 'Made-up Kosher Federation' })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.withCertifier).not.toHaveBeenCalled()
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ label: 'Made-up Kosher Federation', createdBy: 'directory list' }))
  })

  it('a list of places is kept, and read after the answer by the reader every night uses', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'kosher', name: 'Made-up Vaad', home })
    expect(await (await send({ given: 'vaad.example/list' })).json()).toEqual({ ok: true, state: 'list', name: 'Made-up Vaad', given: 'https://vaad.example/list' })
    expect(m.addWatch).not.toHaveBeenCalled()
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    // Not tied to one place, named for whose list it is.
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: 'https://vaad.example/list', resourceId: null, label: 'Made-up Vaad', createdBy: 'place list' })
    // Read now, in full: each place the guide lacks is drafted.
    expect(m.runAndRecord).toHaveBeenCalledWith({ id: 'w-new' }, undefined, undefined, { full: true })
    expect(m.close).toHaveBeenCalledTimes(1)
    expect(m.updateCategory).not.toHaveBeenCalled()
  })

  // Houston, Dec 31: a list's heading, "Kosher in Houston", became the certifier of fourteen places.
  // Add's "Tell me when this list changes", off (Jan 2).
  it('a list given once is read the same way, then not kept', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'kosher', name: 'Made-up Vaad', home })
    await send({ given: 'vaad.example/list', once: true })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.runAndRecord).toHaveBeenCalledWith({ id: 'w-new' }, undefined, undefined, { full: true })
    expect(m.removeWatch).toHaveBeenCalledWith('philly', 'w-new')
    expect(m.removeWatch.mock.invocationCallOrder[0]).toBeGreaterThan(m.runAndRecord.mock.invocationCallOrder[0])
  })

  it('a list that doesn’t say whose it is adds no certifier to the page’s choices', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'kosher', name: 'Kosher in Elmtown', unsaid: true, home })
    expect(await (await send({ given: 'vaad.example/list' })).json()).toMatchObject({ state: 'list', name: 'Kosher in Elmtown' })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.addWatch).toHaveBeenCalled()
    expect(m.withCertifier).not.toHaveBeenCalled()
  })

  // A city never read, Dec 26: a directory of certifiers was taken for a
  // list, kept, and read no places, that night and every night after.
  it('a page taken for a list that gives no place at all isn’t kept, and the choice added for it is taken back', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'kosher', name: 'Made-up Vaad', home })
    const withIt = { id: 'restaurant', detailFields: [{ key: 'kosherCert', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }] }] }
    m.withCertifier.mockReturnValue([{ category: withIt, added: 'Made-up Vaad' }])
    m.runAndRecord.mockResolvedValue({ outcome: { ok: false, error: 'Read no places from this list; its page may have changed. Nothing filed.' } })
    await send({ given: 'vaad.example/list' })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.removeWatch).toHaveBeenCalledWith('philly', 'w-new')
    // The page's fields as they were before the choice was added.
    const [, page, back] = m.updateCategory.mock.calls.at(-1) as [string, string, { fields: { key: string }[] }]
    expect(page).toBe('restaurant')
    expect(back.fields.some((f) => f.key === 'kosherCert')).toBe(false)
    expect(m.updateCategory).toHaveBeenCalledTimes(2)
  })

  it('a list that fails some other way, or reads its places, is kept', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'kosher', name: 'Made-up Vaad', home })
    m.runAndRecord.mockResolvedValue({ outcome: { ok: false, error: 'Couldn’t open this list' } })
    await send({ given: 'vaad.example/list' })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.removeWatch).not.toHaveBeenCalled()
  })

  it('the same list given again says it’s already added, and nothing is read', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'kosher', name: 'Made-up Vaad', home })
    m.listWatches.mockResolvedValue({ available: true, watches: [{ id: 'w1', active: true, url: 'https://www.vaad.example/list/', createdBy: 'place list' }] })
    expect(await (await send({ given: 'vaad.example/list' })).json()).toEqual({ ok: true, state: 'have-list' })
    expect(m.afterCallbacks).toHaveLength(0)
    expect(m.addWatch).not.toHaveBeenCalled()
  })

  it('a certifier that isn’t one of the page’s choices is added before the list is read, and the page’s cache thrown away', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'kosher', name: 'Made-up Vaad', home })
    const withIt = { id: 'restaurant', detailFields: [{ key: 'kosherCert', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }] }] }
    m.withCertifier.mockReturnValue([{ category: withIt, added: 'Made-up Vaad' }])
    await send({ given: 'vaad.example/list' })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.updateCategory).toHaveBeenCalledWith('philly', 'restaurant', { fields: withIt.detailFields })
    expect(m.revalidatePublicContent).toHaveBeenCalledWith({ communities: ['philly'] })
    expect(m.updateCategory.mock.invocationCallOrder[0]).toBeLessThan(m.runAndRecord.mock.invocationCallOrder[0])
  })

  // Dec 30: Keystone-K's, Mekor Habracha's and KCL's lists once went to
  // readers written for each. Every list goes to the one reader now.
  it('a list that once had a reader of its own is kept for the one list reader, like any other', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'list', of: 'kosher', name: 'Keystone-K', home: { url: 'https://keystone-k.org/establishments/', body: '' } })
    expect(await (await send({ given: 'keystone-k.org/establishments' })).json()).toMatchObject({ ok: true, state: 'list', name: 'Keystone-K' })
    for (const fn of m.afterCallbacks.splice(0)) await fn()
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ kind: 'website', resourceId: null, label: 'Keystone-K', createdBy: 'place list' }))
    expect(m.runAndRecord).toHaveBeenCalled()
  })

  it('a calendar is added to the events it reads, named by its own title; with no page of events, it says so', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'calendar', url: 'https://shul.example/calendar' })
    expect(await (await send({ given: 'shul.example/calendar' })).json()).toEqual({ ok: true, state: 'no-events' })
    expect(m.afterCallbacks).toHaveLength(0)
  })

  // The rehearsal, Dec 24: a new guide's page of events starts hidden, and
  // its first calendar was refused with "This guide has no page for events".
  it('a calendar given where the page of events is hidden switches it on, says so, and is read', async () => {
    const events = { id: 'events', label: 'Event', pluralLabel: 'Events', active: false, detailFields: [{ key: 'when', type: 'when', label: 'When' }] }
    m.listCategoriesUncached.mockResolvedValue([category, events])
    m.updateCategory.mockResolvedValue({ ...events, active: true })
    m.findGiven.mockResolvedValue({ ok: false, why: 'calendar', url: 'https://shul.example/calendar' })
    expect(await (await send({ given: 'shul.example/calendar' })).json()).toEqual({ ok: true, state: 'calendar', given: 'https://shul.example/calendar', turnedOn: 'Events' })
    expect(m.updateCategory).toHaveBeenCalledWith('philly', 'events', { active: true })
    expect(m.revalidatePublicContent).toHaveBeenCalledWith({ communities: ['philly'] })
    await Promise.all(m.afterCallbacks.map((f) => f()))
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: 'https://shul.example/calendar' }))
  })

  it('a page of events that is on already is left alone, and nothing is said of it', async () => {
    m.listCategoriesUncached.mockResolvedValue([category, { id: 'events', label: 'Event', pluralLabel: 'Events', active: true, detailFields: [{ key: 'when', type: 'when', label: 'When' }] }])
    m.findGiven.mockResolvedValue({ ok: false, why: 'calendar', url: 'https://shul.example/calendar' })
    expect(await (await send({ given: 'shul.example/calendar' })).json()).toEqual({ ok: true, state: 'calendar', given: 'https://shul.example/calendar' })
    expect(m.updateCategory).not.toHaveBeenCalled()
  })

  it('a page that couldn’t be switched on: the calendar isn’t added', async () => {
    m.listCategoriesUncached.mockResolvedValue([category, { id: 'events', label: 'Event', pluralLabel: 'Events', active: false, detailFields: [{ key: 'when', type: 'when', label: 'When' }] }])
    m.updateCategory.mockResolvedValue(null)
    m.findGiven.mockResolvedValue({ ok: false, why: 'calendar', url: 'https://shul.example/calendar' })
    expect(await (await send({ given: 'shul.example/calendar' })).json()).toEqual({ ok: true, state: 'no-events' })
    expect(m.afterCallbacks).toHaveLength(0)
  })

  it('one already added isn’t added again', async () => {
    m.findGiven.mockResolvedValue({ ok: false, why: 'calendar', url: 'https://shul.example/calendar' })
    m.listWatches.mockResolvedValue({ available: true, watches: [{ id: 'w1', active: true, url: 'https://www.shul.example/calendar/' }] })
    expect(await (await send({ given: 'shul.example/calendar' })).json()).toEqual({ ok: true, state: 'have-list' })
    expect(m.addWatch).not.toHaveBeenCalled()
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
