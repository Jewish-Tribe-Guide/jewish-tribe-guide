import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import type { CategorySubmissionPayload, ResourceSubmission, SubmissionRow } from '@/types'
import { LISTING_PAGE_WATCH_NAME } from './listingPageWatch'
import { KEYSTONE_WATCH_NAME } from './keystoneWatch'
import { REFUAH_WATCH_NAME } from './refuahWatch'

// Same chainable-builder mocking pattern as tagStore.test.ts: getAdminClient
// is mocked as a minimal thenable query-builder stand-in, since these tests
// are about the state machine's branching (which operation applies what,
// which errors surface, what's best-effort) rather than real Postgres
// behavior. The happy-path round trip against a real project is covered by
// submissionStore.integration.test.ts.
function chainable(result: unknown) {
  const builder: Record<string, unknown> = {}
  const self = () => builder
  Object.assign(builder, {
    select: vi.fn(self),
    eq: vi.fn(self),
    in: vi.fn(self),
    order: vi.fn(self),
    or: vi.fn(self),
    limit: vi.fn(self),
    upsert: vi.fn(self),
    insert: vi.fn(self),
    update: vi.fn(self),
    delete: vi.fn(self),
    single: vi.fn(self),
    maybeSingle: vi.fn(self),
    range: vi.fn(self), then: (resolve: (v: unknown) => void) => resolve(result),
  })
  return builder
}

const mockFrom = vi.hoisted(() => vi.fn())
const mockRpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/listingPatch', () => import('@/test/patchAsWholeWrite'))
vi.mock('./supabase/admin', () => ({
  getAdminClient: () => ({ from: mockFrom, rpc: mockRpc }),
}))

const mockListCategories = vi.hoisted(() => vi.fn())
const mockCreateCategory = vi.hoisted(() => vi.fn())
const mockGetCategoryById = vi.hoisted(() => vi.fn())
vi.mock('./categoryStore', () => ({
  listCategories: mockListCategories,
  createCategory: mockCreateCategory,
  getCategoryById: mockGetCategoryById,
}))

const mockUpsertTags = vi.hoisted(() => vi.fn())
vi.mock('./tagStore', () => ({
  upsertTags: mockUpsertTags,
}))

const mockGeocode = vi.hoisted(() => vi.fn())
vi.mock('./geo', () => ({
  geocode: mockGeocode,
}))

const mockFetchPlaceSync = vi.hoisted(() => vi.fn())
const mockFindPlaceStatus = vi.hoisted(() => vi.fn())
vi.mock('./googlePlaces', async () => {
  const actual = await vi.importActual<typeof import('./googlePlaces')>('./googlePlaces')
  return { ...actual, fetchPlaceSync: mockFetchPlaceSync, findPlaceStatus: mockFindPlaceStatus, canAskGoogle: () => true }
})

// The activity log is its own store with its own tests; mocked here so an
// approval's history rows don't land in the resource-insert assertions below
// (several read "the last insert"), and so what gets recorded can be asserted.
const mockRecordActivity = vi.hoisted(() => vi.fn())
vi.mock('./activityStore', () => ({
  recordActivity: mockRecordActivity,
}))

// The eruvim (eruvStore.ts), for an eruv suggestion's queue card and
// approval.
const mockListEruvimForAdmin = vi.hoisted(() => vi.fn())
const mockUpdateEruv = vi.hoisted(() => vi.fn())
const mockAddEruv = vi.hoisted(() => vi.fn())
const mockRemoveEruv = vi.hoisted(() => vi.fn())
vi.mock('./eruvStore', () => ({ listEruvimForAdmin: mockListEruvimForAdmin, updateEruv: mockUpdateEruv, addEruv: mockAddEruv, removeEruv: mockRemoveEruv }))

const mockReportServerError = vi.hoisted(() => vi.fn())
vi.mock('./serverError', () => ({ reportServerError: mockReportServerError }))

const {
  activityForApproval,
  approveOwn,
  decidePart,
  approveSubmission,
  listPendingSubmissions,
  listSubmissionsByStatus,
  rejectSubmission,
  submitGoogleClosure,
  submitListingCreate,
  submitListingDelete,
  submitListingUpdate,
} = await import('./submissionStore')

function baseSubmission(overrides: Partial<SubmissionRow>): SubmissionRow {
  return {
    id: 'sub-1',
    community_id: 'philly',
    operation: 'create',
    target_type: 'listing',
    target_id: null,
    payload: {},
    note: null,
    status: 'pending',
    submitted_by: null,
    created_at: '2026-01-01T00:00:00.000Z',
    reviewed_at: null,
    reviewed_by: null,
    case_number: 1,
    ...overrides,
  }
}

function listingPayload(overrides: Partial<ResourceSubmission> = {}): ResourceSubmission {
  return {
    category: 'synagogue',
    name: 'Test Shul',
    anchorId: 'community',
    distance: null,
    address: '123 Main St',
    phone: '215-555-0100',
    details: {},
    geo: { lat: 39.95, lng: -75.16 },
    ...overrides,
  }
}

afterEach(() => {
  mockFrom.mockReset()
  mockListCategories.mockReset()
  mockCreateCategory.mockReset()
  mockGetCategoryById.mockReset()
  mockUpsertTags.mockReset()
  mockGeocode.mockReset()
  mockFetchPlaceSync.mockReset()
  mockRecordActivity.mockReset()
  mockReportServerError.mockReset()
  mockRpc.mockReset()
  mockListEruvimForAdmin.mockReset()
  mockUpdateEruv.mockReset()
  mockAddEruv.mockReset()
  mockRemoveEruv.mockReset()
})

// ── listPendingSubmissions: category-label resolution ───────────────────────

describe('listPendingSubmissions', () => {
  it('throws with the Supabase error message when the submission query fails', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    await expect(listPendingSubmissions('philly')).rejects.toThrow('Failed to load submissions: boom')
  })

  it('uses the submitted category label for a category-create submission', async () => {
    const sub = baseSubmission({
      target_type: 'category',
      target_id: null,
      payload: { label: 'Brand New Category' } as unknown as Record<string, unknown>,
    })
    mockFrom.mockImplementation((table: string) =>
      table === 'submission' ? chainable({ data: [sub], error: null }) : chainable({ data: [], error: null }),
    )
    mockListCategories.mockResolvedValue([])

    const [result] = await listPendingSubmissions('philly')

    expect(result.categoryLabel).toBe('Brand New Category')
    expect(result.current).toBeNull()
    // No target_id, so the resource table is never queried for "current".
    expect(mockFrom).not.toHaveBeenCalledWith('resource')
  })

  it("resolves a listing submission's category label from the known categories, by the submitted payload's slug", async () => {
    const sub = baseSubmission({
      target_type: 'listing',
      operation: 'create',
      target_id: null,
      payload: { category: 'synagogue' },
    })
    mockFrom.mockReturnValue(chainable({ data: [sub], error: null }))
    mockListCategories.mockResolvedValue([{ id: 'synagogue', label: 'Synagogues' }])

    const [result] = await listPendingSubmissions('philly')

    expect(result.categoryLabel).toBe('Synagogues')
  })

  it('falls back to the raw category slug when it matches no known category', async () => {
    const sub = baseSubmission({
      target_type: 'listing',
      operation: 'create',
      target_id: null,
      payload: { category: 'deleted-category-slug' },
    })
    mockFrom.mockReturnValue(chainable({ data: [sub], error: null }))
    mockListCategories.mockResolvedValue([])

    const [result] = await listPendingSubmissions('philly')

    expect(result.categoryLabel).toBe('deleted-category-slug')
  })

  it("for an update/delete submission with no category in its own payload, falls back to the current row's category", async () => {
    const sub = baseSubmission({
      target_type: 'listing',
      operation: 'delete',
      target_id: 'res-1',
      payload: {},
    })
    const currentResource = { id: 'res-1', category: 'grocery' }
    mockFrom.mockImplementation((table: string) =>
      table === 'submission'
        ? chainable({ data: [sub], error: null })
        : chainable({ data: [currentResource], error: null }),
    )
    mockListCategories.mockResolvedValue([{ id: 'grocery', label: 'Grocery Stores' }])

    const [result] = await listPendingSubmissions('philly')

    expect(result.categoryLabel).toBe('Grocery Stores')
    expect(result.current).toEqual(currentResource)
  })

  it('leaves categoryLabel undefined when neither the payload nor the current row has a category', async () => {
    const sub = baseSubmission({
      target_type: 'listing',
      operation: 'delete',
      target_id: 'res-1',
      payload: {},
    })
    mockFrom.mockImplementation((table: string) =>
      table === 'submission'
        ? chainable({ data: [sub], error: null })
        : chainable({ data: [{ id: 'res-1' }], error: null }),
    )
    mockListCategories.mockResolvedValue([])

    const [result] = await listPendingSubmissions('philly')

    expect(result.categoryLabel).toBeUndefined()
  })

  it('deduplicates target_ids before querying current rows, and skips the resource query entirely when none exist', async () => {
    const subs = [
      baseSubmission({ id: 'a', target_id: null, payload: {} }),
      baseSubmission({ id: 'b', target_id: null, payload: {} }),
    ]
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') throw new Error('should not query resource with no target_ids')
      return chainable({ data: subs, error: null })
    })
    mockListCategories.mockResolvedValue([])

    const results = await listPendingSubmissions('philly')

    expect(results).toHaveLength(2)
    expect(results.every((r) => r.current === null)).toBe(true)
  })

  it('throws with the Supabase error message when the current-rows query fails', async () => {
    const sub = baseSubmission({ target_id: 'res-1', payload: {} })
    mockFrom.mockImplementation((table: string) =>
      table === 'submission'
        ? chainable({ data: [sub], error: null })
        : chainable({ data: null, error: { message: 'timeout' } }),
    )
    mockListCategories.mockResolvedValue([])

    await expect(listPendingSubmissions('philly')).rejects.toThrow('Failed to load current rows: timeout')
  })
})

// ── listSubmissionsByStatus: the admin history view (approved/rejected) ────

describe('listSubmissionsByStatus', () => {
  it('filters by the given status and orders pending by created_at', async () => {
    const builder = chainable({ data: [], error: null })
    mockFrom.mockReturnValue(builder)
    mockListCategories.mockResolvedValue([])

    await listSubmissionsByStatus('philly', 'pending')

    expect(builder.eq).toHaveBeenCalledWith('status', 'pending')
    expect(builder.order).toHaveBeenCalledWith('created_at', { ascending: false })
  })

  it('orders approved/rejected by reviewed_at, most recently decided first', async () => {
    const builder = chainable({ data: [], error: null })
    mockFrom.mockReturnValue(builder)
    mockListCategories.mockResolvedValue([])

    await listSubmissionsByStatus('philly', 'rejected')

    expect(builder.eq).toHaveBeenCalledWith('status', 'rejected')
    expect(builder.order).toHaveBeenCalledWith('reviewed_at', { ascending: false })
  })

  // Nov 20: History read every decided change ever (1,253 approved on
  // live Philly), each matched to its listing. Now a page at a time.
  it('reads a page of History: so many, older than the last shown, ties broken by id', async () => {
    const builder = chainable({ data: [], error: null })
    mockFrom.mockReturnValue(builder)
    mockListCategories.mockResolvedValue([])

    await listSubmissionsByStatus('philly', 'approved', { limit: 51, before: { at: '2026-11-19T10:00:00.000Z', id: 'b1c2' } })

    expect(builder.order).toHaveBeenNthCalledWith(1, 'reviewed_at', { ascending: false })
    expect(builder.order).toHaveBeenNthCalledWith(2, 'id', { ascending: false })
    expect(builder.limit).toHaveBeenCalledWith(51)
    expect(builder.or).toHaveBeenCalledWith('reviewed_at.lt."2026-11-19T10:00:00.000Z",and(reviewed_at.eq."2026-11-19T10:00:00.000Z",id.lt."b1c2")')
  })

  it('the queue is never cut short', async () => {
    const builder = chainable({ data: [], error: null })
    mockFrom.mockReturnValue(builder)
    mockListCategories.mockResolvedValue([])

    await listSubmissionsByStatus('philly', 'pending')

    expect(builder.limit).not.toHaveBeenCalled()
    expect(builder.or).not.toHaveBeenCalled()
  })

  it('enriches results the same way as listPendingSubmissions (category label, current row)', async () => {
    const sub = baseSubmission({ status: 'approved', target_id: 'res-1', payload: { category: 'synagogue' } })
    mockFrom.mockImplementation((table: string) =>
      table === 'submission'
        ? chainable({ data: [sub], error: null })
        : chainable({ data: [{ id: 'res-1', category: 'synagogue' }], error: null }),
    )
    mockListCategories.mockResolvedValue([{ id: 'synagogue', label: 'Synagogues' }])

    const [result] = await listSubmissionsByStatus('philly', 'approved')

    expect(result.categoryLabel).toBe('Synagogues')
    expect(result.current).toEqual({ id: 'res-1', category: 'synagogue' })
  })

  // To do groups by what's decided, not who sent it (the admin redesign's
  // brief, Oct 28): a watch's finding sits with what people send in. It
  // used to be left out, so To do never showed the kosher lists' new places.
  it('keeps what a watch found with what people send in', async () => {
    const watch = (id: string, name: string, category: string) =>
      baseSubmission({ id, operation: 'update', target_id: `res-${id}`, submitted_by: { name }, payload: listingPayload({ category }) as never })
    const subs = [
      watch('shul', LISTING_PAGE_WATCH_NAME, 'synagogue'),
      watch('mikvah', LISTING_PAGE_WATCH_NAME, 'mikvah'),
      watch('food', LISTING_PAGE_WATCH_NAME, 'restaurant'),
      watch('kosher', KEYSTONE_WATCH_NAME, 'restaurant'),
      watch('hospital', REFUAH_WATCH_NAME, 'hospital'),
      baseSubmission({ id: 'visitor', operation: 'update', target_id: 'res-visitor', submitted_by: { email: 'a@example.com' }, payload: listingPayload({ category: 'mikvah' }) as never }),
    ]
    mockFrom.mockImplementation((table: string) => chainable({ data: table === 'submission' ? subs : [], error: null }))
    mockListCategories.mockResolvedValue([
      { id: 'synagogue', label: 'Shuls', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] },
      { id: 'mikvah', label: 'Mikvahs', detailFields: [{ key: 'women_s_hours', label: 'Women’s hours', type: 'hours' }] },
      { id: 'restaurant', label: 'Food', detailFields: [{ key: 'hours', label: 'Hours', type: 'hours' }] },
      { id: 'hospital', label: 'Hospitals', detailFields: [] },
    ])

    expect((await listSubmissionsByStatus('philly', 'pending')).map((s) => s.id)).toEqual(['shul', 'mikvah', 'food', 'kosher', 'hospital', 'visitor'])
    // Decided, they're history like anything else.
    expect(await listSubmissionsByStatus('philly', 'approved')).toHaveLength(6)
  })

  // Nov 11: Mekor Habracha's week from its website, filed with a copy of
  // the newsletter's week as the listing had it then (a 7pm typo). The
  // listing's copy was corrected to 4:30 since; To do showed it changed
  // back to 7pm, though approving puts on the finding's own week only.
  it('shows a shul’s week finding with its own week only, the others as the listing has them now', async () => {
    const fri = (time: string) => ({ id: 'n', name: 'Times for Nov 8 – Nov 13', from: '2026-11-08', to: '2026-11-13', mode: 'replace', kind: 'week', minyanim: [{ id: 'm', on: ['2026-11-13'], tefillah: 'mincha_maariv', time }] })
    const next = { id: 'w', name: 'Times for Nov 20 – Nov 21', from: '2026-11-20', to: '2026-11-21', mode: 'replace', kind: 'week', minyanim: [{ id: 'k', on: ['2026-11-20'], tefillah: 'mincha_maariv', time: '4:25pm' }] }
    const sub = baseSubmission({
      id: 'mekor',
      operation: 'update',
      target_id: 'res-mekor',
      submitted_by: { name: LISTING_PAGE_WATCH_NAME },
      payload: listingPayload({
        category: 'synagogue',
        details: { minyanim: [], minyanim_schedules: [fri('7:00 PM'), next] },
        editedFields: ['minyanim_schedules'],
        source: { readBy: 'ai', from: 'Mekor Habracha’s website', part: { part: 'week', field: 'minyanim', schedules: ['w'] } },
      } as never) as never,
    })
    const listing = { id: 'res-mekor', category: 'synagogue', name: 'Mekor Habracha', address: '', phone: '', details: { minyanim: [], minyanim_schedules: [fri('4:30pm')] } }
    mockFrom.mockImplementation((table: string) => chainable({ data: table === 'submission' ? [sub] : [listing], error: null }))
    mockListCategories.mockResolvedValue([{ id: 'synagogue', label: 'Shuls', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] }])

    const [shown] = await listSubmissionsByStatus('philly', 'pending')
    expect((shown.payload as { details: Record<string, unknown> }).details.minyanim_schedules).toEqual([fri('4:30pm'), next])
  })
})

// ── approveSubmission: dispatch + error surfacing ───────────────────────────

describe('approveSubmission', () => {
  it('throws when the submission does not exist', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'not found' } }))
    await expect(approveSubmission('missing')).rejects.toThrow('Submission not found: not found')
  })

  it('rejects an unsupported target_type (e.g. tag) rather than silently applying nothing', async () => {
    const sub = baseSubmission({ target_type: 'tag' })
    mockFrom.mockReturnValue(chainable({ data: sub, error: null }))
    await expect(approveSubmission('sub-1')).rejects.toThrow(
      'Unsupported submission target_type: tag',
    )
  })

  it('applies a create listing submission, then marks it approved', async () => {
    const sub = baseSubmission({ operation: 'create', payload: listingPayload() as unknown as Record<string, unknown> })

    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceInsertBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })

    let submissionSelectCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionSelectCalls += 1
        return submissionSelectCalls === 1 ? submissionBuilder : approveBuilder
      }
      if (table === 'resource') return resourceInsertBuilder
      throw new Error(`unexpected table ${table}`)
    })
    mockGetCategoryById.mockResolvedValue(null) // skip tag-vocab growth path

    const result = await approveSubmission('sub-1')

    expect(resourceInsertBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Test Shul', status: 'approved' }),
    )
    expect(approveBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'approved' }),
    )
    expect(result.status).toBe('approved')
  })

  // A watch's finding, approved on its job page with one line unticked
  // ("Update 1 on the listing"): the unticked line stays as the listing says.
  it('approves only the ticked lines of an edit, recording what was left out', async () => {
    const fields = [
      { key: 'women_s_hours', label: 'Women’s hours', type: 'text' },
      { key: 'call_before', label: 'Call before', type: 'text' },
    ]
    const row = { id: 'res-1', community_id: 'philly', category: 'mikvah', name: 'Test Mikvah', anchor_id: 'community', distance: null, address: '123 Main St', phone: '215-555-0100', details: { women_s_hours: '8:30 PM', call_before: '10:00 PM' }, status: 'approved' }
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      submitted_by: { name: LISTING_PAGE_WATCH_NAME },
      payload: listingPayload({ category: 'mikvah', name: 'Test Mikvah', details: { women_s_hours: '7:30 PM', call_before: '9:00 PM' } }) as never,
    })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    const resourceBuilder = chainable({ data: row, error: null })
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') return ++submissionCalls === 1 ? chainable({ data: sub, error: null }) : approveBuilder
      if (table === 'resource') return resourceBuilder
      return chainable({ data: null, error: null })
    })
    mockGetCategoryById.mockResolvedValue({ id: 'mikvah', label: 'Mikvahs', detailFields: fields })

    await approveSubmission('sub-1', 'philly', 'admin@x.co', undefined, ['women_s_hours'])

    const applied = (resourceBuilder.update as ReturnType<typeof vi.fn>).mock.calls[0]![0] as { details: Record<string, unknown> }
    expect(applied.details).toMatchObject({ women_s_hours: '7:30 PM', call_before: '10:00 PM' })
    // The last: the first claims it (Nov 18).
    const saved = (approveBuilder.update as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0] as { payload: { reviewEdit: { fields: string[]; asSent: Record<string, unknown> } } }
    expect(saved.payload.reviewEdit).toMatchObject({ by: 'admin@x.co', fields: ['call_before'], asSent: { call_before: '9:00 PM' } })
  })

  it('refuses line-by-line approval of anything but an edit', async () => {
    mockFrom.mockReturnValue(chainable({ data: baseSubmission({ operation: 'create', payload: listingPayload() as never }), error: null }))
    await expect(approveSubmission('sub-1', 'philly', 'a', undefined, ['name'])).rejects.toThrow('Only an edit can be approved line by line.')
  })

  it('records the acting admin as reviewed_by when given', async () => {
    const sub = baseSubmission({ operation: 'create', payload: listingPayload() as unknown as Record<string, unknown> })
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceInsertBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    let submissionSelectCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionSelectCalls += 1
        return submissionSelectCalls === 1 ? submissionBuilder : approveBuilder
      }
      if (table === 'resource') return resourceInsertBuilder
      throw new Error(`unexpected table ${table}`)
    })
    mockGetCategoryById.mockResolvedValue(null)

    await approveSubmission('sub-1', undefined, 'jane@example.com')

    expect(approveBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ reviewed_by: 'jane@example.com' }),
    )
  })

  it('omits reviewed_by entirely rather than writing it null when no admin is given', async () => {
    const sub = baseSubmission({ operation: 'create', payload: listingPayload() as unknown as Record<string, unknown> })
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceInsertBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    let submissionSelectCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionSelectCalls += 1
        return submissionSelectCalls === 1 ? submissionBuilder : approveBuilder
      }
      if (table === 'resource') return resourceInsertBuilder
      throw new Error(`unexpected table ${table}`)
    })
    mockGetCategoryById.mockResolvedValue(null)

    await approveSubmission('sub-1')

    const call = (approveBuilder.update as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Record<string, unknown>
    expect('reviewed_by' in call).toBe(false)
  })

  it('applies an update listing submission by updating the existing row, keyed by target_id', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ name: 'Renamed Shul' }) as unknown as Record<string, unknown>,
    })
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceUpdateBuilder = chainable({ data: { id: 'res-1', details: {} }, error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })

    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      return resourceUpdateBuilder
    })
    mockGetCategoryById.mockResolvedValue(null)

    await approveSubmission('sub-1')

    expect(resourceUpdateBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Renamed Shul' }),
    )
    expect(resourceUpdateBuilder.eq).toHaveBeenCalledWith('id', 'res-1')
  })

  it('throws when an update submission is missing target_id', async () => {
    const sub = baseSubmission({ operation: 'update', target_id: null, payload: listingPayload() as unknown as Record<string, unknown> })
    mockFrom.mockReturnValue(chainable({ data: sub, error: null }))
    await expect(approveSubmission('sub-1')).rejects.toThrow('Update submission missing target_id.')
  })

  it('throws when a delete submission is missing target_id', async () => {
    const sub = baseSubmission({ operation: 'delete', target_id: null })
    mockFrom.mockReturnValue(chainable({ data: sub, error: null }))
    await expect(approveSubmission('sub-1')).rejects.toThrow('Delete submission missing target_id.')
  })

  it('archives (soft-deletes) rather than hard-deleting the resource row', async () => {
    const sub = baseSubmission({ operation: 'delete', target_id: 'res-1' })
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceUpdateBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })

    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      if (table === 'resource') return resourceUpdateBuilder
      throw new Error(`unexpected table ${table}`)
    })

    await approveSubmission('sub-1')

    expect(resourceUpdateBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'archived' }),
    )
    expect(resourceUpdateBuilder.delete).not.toHaveBeenCalled()
    expect(resourceUpdateBuilder.eq).toHaveBeenCalledWith('id', 'res-1')
  })

  it('surfaces the underlying error when applying the listing change fails', async () => {
    const sub = baseSubmission({ operation: 'delete', target_id: 'res-1' })
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceUpdateBuilder = chainable({ error: { message: 'db down' } })

    mockFrom.mockImplementation((table: string) => (table === 'submission' ? submissionBuilder : resourceUpdateBuilder))

    await expect(approveSubmission('sub-1')).rejects.toThrow('Failed to archive listing: db down')
  })

  // Nov 21, the save survey: the claim came before Google and the map
  // point, so a function stopped there left the change "approved" with
  // nothing on the site, out of the queue for good.
  it('does the slow work before claiming it: if that fails, it was never marked approved', async () => {
    const sub = baseSubmission({ operation: 'create', payload: listingPayload({ geo: undefined }) as unknown as Record<string, unknown> })
    const submissionBuilder = chainable({ data: sub, error: null })
    mockFrom.mockImplementation((table: string) => (table === 'submission' ? submissionBuilder : chainable({ error: null })))
    mockGetCategoryById.mockResolvedValue(null)
    mockGeocode.mockRejectedValue(new Error('timed out'))

    await expect(approveSubmission('sub-1')).rejects.toThrow('timed out')
    expect(submissionBuilder.update).not.toHaveBeenCalled()
  })

  it('says so when a change that failed can’t be put back to waiting', async () => {
    const sub = baseSubmission({ operation: 'delete', target_id: 'res-1' })
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') return chainable({ error: { message: 'db down' } })
      submissionCalls += 1
      if (submissionCalls === 1) return chainable({ data: sub, error: null })
      if (submissionCalls === 2) return chainable({ data: { id: 'sub-1' }, error: null })
      return chainable({ error: { message: 'still down' } })
    })

    await expect(approveSubmission('sub-1')).rejects.toThrow('Failed to archive listing: db down')
    expect(mockReportServerError).toHaveBeenCalledWith(expect.stringContaining('sub-1'), 'still down')
  })

  // Nov 21: once the listing is on, a failed last write only loses the
  // record's who and what. Failing the approval told the admin their Add
  // didn't happen, and adding again put the listing on twice.
  it('a listing already on the site isn’t reported as failed when its record can’t be finished', async () => {
    const sub = baseSubmission({ operation: 'create', payload: listingPayload() as unknown as Record<string, unknown> })
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') return chainable({ data: { id: 'res-new' }, error: null })
      submissionCalls += 1
      if (submissionCalls === 1) return chainable({ data: sub, error: null })
      if (submissionCalls === 2) return chainable({ data: { id: 'sub-1' }, error: null })
      return chainable({ data: null, error: { message: 'timeout' } })
    })
    mockGetCategoryById.mockResolvedValue(null)

    const row = await approveSubmission('sub-1', undefined, 'admin@x.co')
    expect(row).toMatchObject({ id: 'sub-1', status: 'approved', target_id: 'res-new', reviewed_by: 'admin@x.co' })
    expect(mockReportServerError).toHaveBeenCalledWith(expect.stringContaining('sub-1'), 'timeout')
  })

  it('an admin’s own change that fails is taken back out of the queue, while it still waits', async () => {
    const filed = baseSubmission({ id: 'own-1', operation: 'delete', target_id: 'res-1' })
    const builders: ReturnType<typeof chainable>[] = []
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') return chainable({ error: { message: 'db down' } })
      submissionCalls += 1
      const b = chainable({ data: submissionCalls === 1 ? filed : { id: 'own-1' }, error: null })
      builders.push(b)
      return b
    })

    await expect(approveOwn(filed, 'philly', 'admin@x.co')).rejects.toThrow('db down')
    const removal = builders.find((b) => (b.delete as ReturnType<typeof vi.fn>).mock.calls.length)
    expect(removal?.eq).toHaveBeenCalledWith('id', 'own-1')
    expect(removal?.eq).toHaveBeenCalledWith('status', 'pending')
  })

  // An edit keeps the listing's own keys from the listing as it is; a read
  // that failed went on as if there were none, and the update wiped them.
  it('doesn’t update a listing it couldn’t read first', async () => {
    const sub = baseSubmission({ operation: 'update', target_id: 'res-1', payload: listingPayload() as unknown as Record<string, unknown> })
    const resourceBuilder = chainable({ data: null, error: { message: 'timeout' } })
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') return resourceBuilder
      submissionCalls += 1
      return chainable({ data: submissionCalls === 1 ? sub : { id: 'sub-1' }, error: null })
    })
    mockGetCategoryById.mockResolvedValue(null)

    await expect(approveSubmission('sub-1')).rejects.toThrow('Couldn’t read the listing: timeout')
    expect(resourceBuilder.update).not.toHaveBeenCalled()
  })

  it('does not fail approval when tag-vocabulary growth throws (best-effort)', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({ details: { kosher: ['OU'] } }) as unknown as Record<string, unknown>,
    })
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceInsertBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })

    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      return resourceInsertBuilder
    })
    mockGetCategoryById.mockRejectedValue(new Error('category lookup exploded'))
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const result = await approveSubmission('sub-1')

    expect(result.status).toBe('approved')
    expect(consoleSpy).toHaveBeenCalled()
  })

  it('grows the tag vocabulary only for tags-type fields with a tagGroup, using their submitted labels', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        details: { kosher: ['OU', 'Star-K'], notes: 'plain text field' },
      }) as unknown as Record<string, unknown>,
    })
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceInsertBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })

    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      return resourceInsertBuilder
    })
    mockGetCategoryById.mockResolvedValue({
      detailFields: [
        { key: 'kosher', type: 'tags', tagGroup: 'kosher_product' },
        { key: 'notes', type: 'text' },
      ],
    })

    await approveSubmission('sub-1')

    expect(mockUpsertTags).toHaveBeenCalledTimes(1)
    expect(mockUpsertTags).toHaveBeenCalledWith('philly', ['OU', 'Star-K'], 'kosher_product')
  })

  describe('applyCategory', () => {
    it('rejects a non-create category operation', async () => {
      const sub = baseSubmission({ target_type: 'category', operation: 'update' })
      mockFrom.mockReturnValue(chainable({ data: sub, error: null }))
      await expect(approveSubmission('sub-1')).rejects.toThrow('Unsupported category operation: update')
    })

    it('creates the category, then geocodes and inserts its first listing when no geo was captured client-side', async () => {
      const payload: CategorySubmissionPayload = {
        label: 'New Category',
        firstListing: {
          name: 'First Place',
          anchorId: '',
          distance: null,
          address: '456 Oak Ave',
          phone: '',
        },
      }
      const sub = baseSubmission({ target_type: 'category', payload: payload as unknown as Record<string, unknown> })
      const submissionBuilder = chainable({ data: sub, error: null })
      const resourceInsertBuilder = chainable({ error: null })
      const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })

      let submissionCalls = 0
      mockFrom.mockImplementation((table: string) => {
        if (table === 'submission') {
          submissionCalls += 1
          return submissionCalls === 1 ? submissionBuilder : approveBuilder
        }
        return resourceInsertBuilder
      })
      mockCreateCategory.mockResolvedValue({ id: 'new-cat' })
      mockGeocode.mockResolvedValue({ lat: 40, lng: -75 })

      await approveSubmission('sub-1')

      expect(mockGeocode).toHaveBeenCalledWith('456 Oak Ave')
      expect(resourceInsertBuilder.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'new-cat',
          name: 'First Place',
          anchor_id: 'community', // falls back to 'community' when anchorId is falsy
          details: { geo: { lat: 40, lng: -75 } },
        }),
      )
    })

    it('uses client-captured geo for the first listing without calling geocode', async () => {
      const payload: CategorySubmissionPayload = {
        label: 'New Category',
        firstListing: {
          name: 'First Place',
          anchorId: 'hospital-a',
          distance: null,
          address: '456 Oak Ave',
          phone: '',
          geo: { lat: 1, lng: 2 },
        },
      }
      const sub = baseSubmission({ target_type: 'category', payload: payload as unknown as Record<string, unknown> })
      const submissionBuilder = chainable({ data: sub, error: null })
      const resourceInsertBuilder = chainable({ error: null })
      const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })

      let submissionCalls = 0
      mockFrom.mockImplementation((table: string) => {
        if (table === 'submission') {
          submissionCalls += 1
          return submissionCalls === 1 ? submissionBuilder : approveBuilder
        }
        return resourceInsertBuilder
      })
      mockCreateCategory.mockResolvedValue({ id: 'new-cat' })

      await approveSubmission('sub-1')

      expect(mockGeocode).not.toHaveBeenCalled()
      expect(resourceInsertBuilder.insert).toHaveBeenCalledWith(
        expect.objectContaining({ details: { geo: { lat: 1, lng: 2 } }, anchor_id: 'hospital-a' }),
      )
    })
  })
})

// ── approveSubmission: Google-sync field ownership (resolveGoogleFields) ────

function shulCategory(overrides: Record<string, unknown> = {}) {
  return {
    id: 'synagogue',
    label: 'Synagogue',
    pluralLabel: 'Synagogues',
    icon: '🕍',
    description: '',
    detailFields: [
      { key: 'hours', label: 'Hours', type: 'hours' as const },
      { key: 'website', label: 'Website', type: 'url' as const },
    ],
    kind: 'listing' as const,
    hasAddress: true,
    hasPhone: true,
    ...overrides,
  }
}

function placeSync(overrides: Record<string, unknown> = {}) {
  return {
    name: null,
    hours: null,
    phone: null,
    address: null,
    website: null,
    businessStatus: 'OPERATIONAL' as const,
    description: null,
    ...overrides,
  }
}

// chainable() types its builder as Record<string, unknown>, so a mocked
// method's own .mock.calls needs a cast to read back what it was called
// with — same shape vi.fn() already is, just not declared that way here.
function lastCallArg(fn: unknown): { details: Record<string, unknown> } {
  const calls = (fn as ReturnType<typeof vi.fn>).mock.calls
  return calls[calls.length - 1][0]
}

describe('approveSubmission: Google-sync field ownership', () => {
  function mockCreateFlow(sub: SubmissionRow) {
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceInsertBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      return resourceInsertBuilder
    })
    return resourceInsertBuilder
  }

  it('owns a field whose submitted value matches its autofill snapshot — no Google call needed', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: 'Test Shul',
        phone: '', // isolates the assertion to the name field alone
        details: { placeId: 'place-1', googleAutofill: { name: 'Test Shul' } },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).toContain('name')
    expect(written.details.googleAutofill).toBeUndefined()
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  // Regression test for a real prod bug (Cheezy Vegan Cafe): jsonb storage
  // reorders an object's keys, so by the time approveSubmission re-reads the
  // submission row, `details.hours` (chronological key order, as the form
  // built it) no longer matches `googleAutofill.hours` (the same hours,
  // pre-stringified before ever going into jsonb) byte-for-byte — even
  // though they're the exact same hours. A plain string comparison wrongly
  // denied ownership; normalizeForCompare now canonicalizes key order on
  // both sides before comparing.
  it('owns an hours field whose value matches its autofill snapshot, even when jsonb has reordered the keys', async () => {
    const hours = {
      sun: { open: '08:00', close: '16:00' },
      mon: { open: '07:00', close: '20:00' },
      tue: { open: '07:00', close: '20:00' },
      wed: { open: '07:00', close: '20:00' },
      thu: { open: '07:00', close: '20:00' },
      fri: { open: '07:00', close: '21:00' },
      sat: { open: '08:00', close: '21:00' },
    }
    // Alphabetically reordered — what jsonb actually hands back, per the
    // real prod row this test is modeled on.
    const hoursAsStoredByJsonb = {
      fri: hours.fri,
      mon: hours.mon,
      sat: hours.sat,
      sun: hours.sun,
      thu: hours.thu,
      tue: hours.tue,
      wed: hours.wed,
    }
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: '', // isolate the assertion to hours alone
        phone: '', // (both auto-own via isEmptyValue, no live check needed)
        details: {
          placeId: 'place-1',
          hours: hoursAsStoredByJsonb,
          googleAutofill: { hours: JSON.stringify(hours) },
        },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).toContain('hours')
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  it('does not own a field whose submitted value differs from its autofill snapshot', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: 'Test Shul',
        phone: '', // isolates the assertion to the name field alone
        details: { placeId: 'place-1', googleAutofill: { name: 'A Different Name' } },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).not.toContain('name')
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  // `description` (googleDescription) used to be a Google-only concept with
  // no ownership tracking at all — these two mirror the `name` tests above,
  // now that it's an ordinary ownable field. Matched by a fixed key, not
  // label, unlike `website` — see useListingDraft's handlePlaceSelect
  // on the convention.
  it('owns a description field whose submitted value matches its autofill snapshot — no Google call needed', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: '',
        phone: '', // isolates the assertion to the description field alone
        details: {
          placeId: 'place-1',
          googleDescription: "Google's editorial summary.",
          googleAutofill: { description: "Google's editorial summary." },
        },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(
      shulCategory({ detailFields: [{ key: 'googleDescription', label: 'Description', type: 'text' as const }] }),
    )

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).toContain('description')
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  it('does not own a description field the submitter wrote themselves', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: '',
        phone: '',
        details: {
          placeId: 'place-1',
          googleDescription: 'Written by the community, not autofilled at all.',
        },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(
      shulCategory({ detailFields: [{ key: 'googleDescription', label: 'Description', type: 'text' as const }] }),
    )
    mockFetchPlaceSync.mockResolvedValue(placeSync({ description: "Google's own, different summary." }))

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).not.toContain('description')
  })

  it('falls back to a live Google check for a field that was never autofilled', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        phone: '215-555-0100',
        details: { placeId: 'place-1' }, // no googleAutofill at all
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())
    mockFetchPlaceSync.mockResolvedValue(placeSync({ phone: '215-555-0100' }))

    await approveSubmission('sub-1')

    expect(mockFetchPlaceSync).toHaveBeenCalledWith('place-1')
    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).toContain('phone')
  })

  it('does not own a field when the live Google check disagrees', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        phone: '215-555-0100',
        details: { placeId: 'place-1' },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())
    mockFetchPlaceSync.mockResolvedValue(placeSync({ phone: '215-555-9999' }))

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).not.toContain('phone')
  })

  it('does not own a field when Google can’t be reached to verify it', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        phone: '215-555-0100',
        details: { placeId: 'place-1' },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())
    mockFetchPlaceSync.mockResolvedValue(null) // Google request failed

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).not.toContain('phone')
  })

  it('always treats an empty field as fillable, with no check of any kind', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: '',
        phone: '',
        details: { placeId: 'place-1' },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).toContain('phone')
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  // Nov 20: the Google fields, the item dates, the tag vocabulary and what
  // changed each read the category again, a round trip apiece.
  it('reads the category once per approval, and again for the next one', async () => {
    const sub = baseSubmission({ operation: 'create', payload: listingPayload({ details: { placeId: 'place-1', googleAutofill: { name: 'Test Shul' } } }) as unknown as Record<string, unknown> })
    mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')
    expect(mockGetCategoryById).toHaveBeenCalledTimes(1)

    mockCreateFlow(sub)
    await approveSubmission('sub-1')
    expect(mockGetCategoryById, 'nothing outlives its approval').toHaveBeenCalledTimes(2)
  })

  it('never resolves googleFields for a sync-ineligible category', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        category: 'whatsapp',
        details: { placeId: 'place-1', googleAutofill: { phone: '215-555-0100' } },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).toBeUndefined()
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  it('never resolves googleFields for an address-less category, regardless of its id (no hardcoded id list)', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        category: 'young-professional', // Networking — not on any hardcoded exclusion list
        details: { placeId: 'place-1', googleAutofill: { phone: '215-555-0100' } },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue({ ...shulCategory, id: 'young-professional', hasAddress: false })

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.googleFields).toBeUndefined()
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  it('edit: an unchanged field keeps its prior ownership, with no check at all', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({
        phone: '215-555-0100', // same as existing below
        details: { placeId: 'place-1' },
      }) as unknown as Record<string, unknown>,
    })
    const submissionBuilder = chainable({ data: sub, error: null })
    const existingRow = { id: 'res-1', name: 'Test Shul', phone: '215-555-0100', details: { placeId: 'place-1', googleFields: ['phone'] } }
    const readBuilder = chainable({ data: existingRow, error: null })
    const updateBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    let resourceCalls = 0
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      // First resource call is the existing-row read, second is the write.
      resourceCalls += 1
      return resourceCalls === 1 ? readBuilder : updateBuilder
    })
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
    const written = lastCallArg(updateBuilder.update)
    expect(written.details.googleFields).toContain('phone')
  })

  /** An edit whose existing row and payload you control, returning the write. */
  function mockUpdateFlow(sub: SubmissionRow, existingRow: Record<string, unknown>) {
    const submissionBuilder = chainable({ data: sub, error: null })
    const readBuilder = chainable({ data: existingRow, error: null })
    const updateBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    let resourceCalls = 0
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      resourceCalls += 1
      return resourceCalls === 1 ? readBuilder : updateBuilder
    })
    return updateBuilder
  }

  it('edit: clearing a field Google kept leaves it blank next morning, with no check (GoogleBlank7)', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ phone: '', details: { placeId: 'place-1' } }) as unknown as Record<string, unknown>,
    })
    const updateBuilder = mockUpdateFlow(sub, { id: 'res-1', name: 'Test Shul', phone: '215-555-0100', details: { placeId: 'place-1', googleFields: ['name', 'phone'] } })
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    const written = lastCallArg(updateBuilder.update)
    expect(written.details.googleFields).toEqual(['name'])
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  // An edit's payload is built from the category's configured detailFields
  // only, and applying an update replaces `details` wholesale — so every
  // approved edit was wiping the listing's sync state along with it. The one
  // that actually bites: an admin's business-status override, silently undone
  // by the next edit anyone submitted.
  it('edit: keeps sync state and an admin override the submitter never sees', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ details: { placeId: 'place-1' } }) as unknown as Record<string, unknown>,
    })
    const updateBuilder = mockUpdateFlow(sub, {
      id: 'res-1',
      name: 'Test Shul',
      details: {
        placeId: 'place-1',
        googleSyncedAt: '2026-08-01T03:00:00.000Z',
        businessStatus: 'CLOSED_TEMPORARILY',
        businessStatusOverride: 'OPERATIONAL',
        businessStatusChangedAt: '2026-07-30T03:00:00.000Z',
        googleDescription: 'A neighbourhood shul.',
      },
    })
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    const written = lastCallArg(updateBuilder.update)
    expect(written.details.businessStatusOverride).toBe('OPERATIONAL')
    expect(written.details.businessStatus).toBe('CLOSED_TEMPORARILY')
    expect(written.details.businessStatusChangedAt).toBe('2026-07-30T03:00:00.000Z')
    expect(written.details.googleDescription).toBe('A neighbourhood shul.')
  })

  // Board G2 (Nov 30): an edit from the "+ Add" box carries the eruv's
  // status as the public sees it (no email address). On approval, where
  // it's read from is the listing's as it is then; the Up or Down is the edit's.
  it('edit: an eruv’s status keeps where it’s read from; the visitor’s Up or Down is applied', async () => {
    const said = { status: 'down', at: '2026-11-27T20:10:00Z' }
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ category: 'eruv-information', details: { eruvStatus: { emailed: true, said } } }) as unknown as Record<string, unknown>,
    })
    const updateBuilder = mockUpdateFlow(sub, { id: 'res-1', name: 'Northeast Eruv', category: 'eruv-information', details: { eruvStatus: { email: 'ne@groups.example' } } })
    mockGetCategoryById.mockResolvedValue(makeCategory({ id: 'eruv-information', kind: 'eruv', detailFields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }] }))

    await approveSubmission('sub-1')

    expect(lastCallArg(updateBuilder.update).details.eruvStatus).toEqual({ email: 'ne@groups.example', said })
  })

  // Board G3 (Nov 30): a visitor's note on the map is the edit's; what of
  // the map shows, and a note an admin cleared while it waited, are not.
  it('edit: an eruv’s map takes the visitor’s note, and keeps what shows as the listing has it', async () => {
    const cleared = { at: [39.9, -75.1], text: 'Old note', on: '2026-11-01T00:00:00Z' }
    const note = { at: [39.95, -75.17], text: 'Wire down at 25th', on: '2026-11-30T12:00:00Z' }
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      created_at: '2026-11-30T12:00:01Z',
      payload: listingPayload({ category: 'eruv-information', details: { eruvMap: { url: 'https://cc.example/map.kml', notes: [cleared, note] } } }) as unknown as Record<string, unknown>,
    })
    const updateBuilder = mockUpdateFlow(sub, { id: 'res-1', name: 'Center City Eruv', category: 'eruv-information', details: { eruvMap: { url: 'https://cc.example/map.kml', leaveOut: ['Old'] } } })
    mockGetCategoryById.mockResolvedValue(makeCategory({ id: 'eruv-information', kind: 'eruv', detailFields: [{ key: 'eruvMap', label: 'Map', type: 'mapLine' }] }))

    await approveSubmission('sub-1')

    expect(lastCallArg(updateBuilder.update).details.eruvMap).toEqual({ url: 'https://cc.example/map.kml', leaveOut: ['Old'], notes: [note] })
  })

  // Tracker 110 (Nov 30): an admin's own Update the listing on Places sets
  // what of the map shows, clears notes, and says whether the page is dated;
  // where each is read from stays the listing's (its source line's Change).
  it('an admin’s own edit: what shows, cleared notes and Dated are theirs; where it’s read from is not', async () => {
    const note = { at: [39.95, -75.17], text: 'Wire down at 25th', on: '2026-11-30T12:00:00Z' }
    const said = { status: 'down', at: '2026-11-27T20:10:00Z' }
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      submitted_by: { name: 'admin@x.co', email: 'admin@x.co' },
      payload: listingPayload({
        category: 'eruv-information',
        details: { eruvStatus: { page: 'https://elsewhere.example', dated: true }, eruvMap: { url: 'https://elsewhere.example/m.kml', leaveOut: ['Bridge'], hidePoints: true } },
      }) as unknown as Record<string, unknown>,
    })
    const updateBuilder = mockUpdateFlow(sub, {
      id: 'res-1',
      name: 'Center City Eruv',
      category: 'eruv-information',
      details: { eruvStatus: { page: 'https://cc.example/status', said }, eruvMap: { url: 'https://cc.example/map.kml', notes: [note] } },
    })
    mockGetCategoryById.mockResolvedValue(
      makeCategory({ id: 'eruv-information', kind: 'eruv', detailFields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }, { key: 'eruvMap', label: 'Map', type: 'mapLine' }] }),
    )

    await approveSubmission('sub-1', 'philly', 'admin@x.co')

    const details = lastCallArg(updateBuilder.update).details
    expect(details.eruvStatus).toEqual({ page: 'https://cc.example/status', dated: true })
    expect(details.eruvMap).toEqual({ url: 'https://cc.example/map.kml', leaveOut: ['Bridge'], hidePoints: true })
  })

  it('an edit that doesn’t carry an eruv’s Status or Map leaves them as they are', async () => {
    const stored = { eruvStatus: { email: 'ne@groups.example' }, eruvMap: { url: 'https://ne.example/map.kml', leaveOut: ['Old'] } }
    const sub = baseSubmission({ operation: 'update', target_id: 'res-1', payload: listingPayload({ category: 'eruv-information', details: {} }) as unknown as Record<string, unknown> })
    const updateBuilder = mockUpdateFlow(sub, { id: 'res-1', name: 'Northeast Eruv', category: 'eruv-information', details: stored })
    mockGetCategoryById.mockResolvedValue(makeCategory({ id: 'eruv-information', kind: 'eruv', detailFields: [] }))

    await approveSubmission('sub-1')

    expect(lastCallArg(updateBuilder.update).details).toMatchObject(stored)
  })

  // ...but an edit that legitimately supplies one still wins. The intake form
  // now captures businessStatus when someone picks the place from Google.
  it('edit: a value the submission does supply beats the preserved one', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({
        details: { placeId: 'place-1', businessStatus: 'CLOSED_TEMPORARILY' },
      }) as unknown as Record<string, unknown>,
    })
    const updateBuilder = mockUpdateFlow(sub, {
      id: 'res-1',
      name: 'Test Shul',
      details: { placeId: 'place-1', businessStatus: 'OPERATIONAL' },
    })
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    expect(lastCallArg(updateBuilder.update).details.businessStatus).toBe('CLOSED_TEMPORARILY')
  })

  // "Last synced at 3am" is only a claim about the place that was synced. Once
  // an edit repoints the listing at a different Google place, everything the
  // old sync wrote describes a different business, and the timestamp is
  // asserting a freshness the row no longer has. Clearing it is also what
  // tells the post-approval sync there is something new to fetch — the
  // alternative was comparing before/after place ids in the route, where the
  // old value is already gone by then.
  it('edit: repointing at a different Google place clears the sync timestamp', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ details: { placeId: 'place-CORRECTED' } }) as unknown as Record<string, unknown>,
    })
    const updateBuilder = mockUpdateFlow(sub, {
      id: 'res-1',
      name: 'Test Shul',
      details: { placeId: 'place-WRONG', googleSyncedAt: '2026-08-01T03:00:00.000Z' },
    })
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    const written = lastCallArg(updateBuilder.update)
    expect(written.details.googleSyncedAt).toBeUndefined()
  })

  // The common case, and the one that should cost nothing: a note or a tag
  // changes, the Google match doesn't, so the timestamp stands and no Google
  // call is spent on approval.
  it('edit: an ordinary change leaves the sync timestamp alone', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ details: { placeId: 'place-1' } }) as unknown as Record<string, unknown>,
    })
    const updateBuilder = mockUpdateFlow(sub, {
      id: 'res-1',
      name: 'Test Shul',
      details: { placeId: 'place-1', googleSyncedAt: '2026-08-01T03:00:00.000Z' },
    })
    mockGetCategoryById.mockResolvedValue(shulCategory())

    await approveSubmission('sub-1')

    const written = lastCallArg(updateBuilder.update)
    expect(written.details.googleSyncedAt).toBe('2026-08-01T03:00:00.000Z')
  })

  it('edit: a changed field is re-checked even without a fresh autofill snapshot', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({
        phone: '215-555-9999', // changed from existing below
        details: { placeId: 'place-1' },
      }) as unknown as Record<string, unknown>,
    })
    const submissionBuilder = chainable({ data: sub, error: null })
    const existingRow = { id: 'res-1', name: 'Test Shul', phone: '215-555-0100', details: { placeId: 'place-1', googleFields: ['phone'] } }
    const readBuilder = chainable({ data: existingRow, error: null })
    const updateBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    let resourceCalls = 0
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      resourceCalls += 1
      return resourceCalls === 1 ? readBuilder : updateBuilder
    })
    mockGetCategoryById.mockResolvedValue(shulCategory())
    mockFetchPlaceSync.mockResolvedValue(placeSync({ phone: '215-555-1111' })) // matches neither old nor new

    await approveSubmission('sub-1')

    expect(mockFetchPlaceSync).toHaveBeenCalledWith('place-1')
    const written = lastCallArg(updateBuilder.update)
    expect(written.details.googleFields).not.toContain('phone')
  })
})

// ── approveSubmission: mismatched placeId → verifiedPlaceId ────────────────

describe('approveSubmission: placeId vs verifiedPlaceId', () => {
  function mockCreateFlow(sub: SubmissionRow) {
    const submissionBuilder = chainable({ data: sub, error: null })
    const resourceInsertBuilder = chainable({ error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      return resourceInsertBuilder
    })
    return resourceInsertBuilder
  }

  it('moves a name-mismatched placeId to verifiedPlaceId and never live-checks it', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: 'The Kosher Grill',
        phone: '',
        details: { placeId: 'place-citizens-bank', googleAutofill: { name: 'Citizens Bank Park' } },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory)

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.placeId).toBeUndefined()
    expect(written.details.verifiedPlaceId).toBe('place-citizens-bank')
    expect(mockFetchPlaceSync).not.toHaveBeenCalled()
  })

  // The user, Nov 2: a list's new place filed before the lists kept Google's
  // place (Nov 3) is looked up as it's approved, so it fills from Google
  // like the rest; only when Google's name for it is the list's, and never
  // for a visitor's add, which brings its own from the address it picked.
  it('looks up Google’s place for a list’s new place filed without one', async () => {
    const listed = (name: string, by: string) =>
      baseSubmission({ operation: 'create', submitted_by: { name: by }, payload: listingPayload({ name, phone: '', details: {} }) as unknown as Record<string, unknown> })
    mockGetCategoryById.mockResolvedValue(shulCategory)
    mockFindPlaceStatus.mockImplementation(async (name: string) => ({ placeId: `id:${name}`, name: name === 'Rivka Cakes' ? 'Rivka Cakes' : 'Wawa', businessStatus: 'OPERATIONAL' }))

    let insert = mockCreateFlow(listed('Rivka Cakes', KEYSTONE_WATCH_NAME))
    await approveSubmission('sub-1')
    expect(lastCallArg(insert.insert).details.placeId).toBe('id:Rivka Cakes')

    insert = mockCreateFlow(listed('Z Candy Bar', KEYSTONE_WATCH_NAME))
    await approveSubmission('sub-1')
    expect(lastCallArg(insert.insert).details.placeId).toBeUndefined()

    mockFindPlaceStatus.mockClear()
    insert = mockCreateFlow(listed('Rivka Cakes', 'A visitor'))
    await approveSubmission('sub-1')
    expect(mockFindPlaceStatus).not.toHaveBeenCalled()
    expect(lastCallArg(insert.insert).details.placeId).toBeUndefined()
  })

  // The stadium's "Permanently closed" must not close the grill inside it.
  it('drops the businessStatus read off that other business, too', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: 'The Kosher Grill',
        phone: '',
        details: {
          placeId: 'place-citizens-bank',
          businessStatus: 'CLOSED_PERMANENTLY',
          googleAutofill: { name: 'Citizens Bank Park' },
        },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory)

    await approveSubmission('sub-1')

    expect(lastCallArg(resourceInsertBuilder.insert).details.businessStatus).toBeUndefined()
  })

  it('keeps a placeId whose picked name overlaps the listing name', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: 'Kosher Grill',
        phone: '',
        details: { placeId: 'place-1', googleAutofill: { name: 'The Kosher Grill Philly' } },
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory)

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.placeId).toBe('place-1')
    expect(written.details.verifiedPlaceId).toBeUndefined()
  })

  // FINE WINE & GOOD SPIRITS (Oct 28): sent with the street address picked,
  // fixed in the queue by picking the store. Approval links the store, and
  // Google owns the rows it filled.
  it('links the place an admin picked in the queue, and gives Google the rows it filled', async () => {
    const sent = listingPayload({
      name: '1515 Locust St',
      phone: '',
      details: { placeId: 'place-address', googleAutofill: { name: '1515 Locust St' } },
    })
    const sub = baseSubmission({ operation: 'create', payload: sent as unknown as Record<string, unknown> })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory())

    const edited = {
      ...sent,
      name: 'FINE WINE & GOOD SPIRITS',
      phone: '(215) 545-1112',
      details: {
        ...sent.details,
        placeId: 'place-store',
        businessStatus: 'OPERATIONAL',
        googleAutofill: { name: 'FINE WINE & GOOD SPIRITS', phone: '(215) 545-1112' },
      },
    }
    await approveSubmission('sub-1', 'philly', 'admin@example.org', edited)

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.placeId).toBe('place-store')
    expect(written.details.verifiedPlaceId).toBeUndefined()
    expect(written.details.businessStatus).toBe('OPERATIONAL')
    expect(written.details.googleFields).toEqual(expect.arrayContaining(['name', 'phone']))
  })

  it('trusts a placeId with no autofill name captured to compare against', async () => {
    const sub = baseSubmission({
      operation: 'create',
      payload: listingPayload({
        name: 'Kosher Grill',
        phone: '',
        details: { placeId: 'place-1' }, // no googleAutofill at all
      }) as unknown as Record<string, unknown>,
    })
    const resourceInsertBuilder = mockCreateFlow(sub)
    mockGetCategoryById.mockResolvedValue(shulCategory)

    await approveSubmission('sub-1')

    const written = lastCallArg(resourceInsertBuilder.insert)
    expect(written.details.placeId).toBe('place-1')
    expect(written.details.verifiedPlaceId).toBeUndefined()
  })
})

// ── rejectSubmission ─────────────────────────────────────────────────────────

describe('rejectSubmission', () => {
  it('marks the submission rejected without touching any live table', async () => {
    const sub = baseSubmission({ status: 'rejected' })
    const builder = chainable({ data: sub, error: null })
    mockFrom.mockReturnValue(builder)

    const result = await rejectSubmission('sub-1')

    expect(mockFrom).toHaveBeenCalledWith('submission')
    expect(mockFrom).not.toHaveBeenCalledWith('resource')
    expect(builder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'rejected' }))
    expect(result.status).toBe('rejected')
  })

  it('surfaces the Supabase error message on failure', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    await expect(rejectSubmission('sub-1')).rejects.toThrow('Failed to reject submission: boom')
  })

  it('records the acting admin as reviewed_by when given', async () => {
    const sub = baseSubmission({ status: 'rejected' })
    const builder = chainable({ data: sub, error: null })
    mockFrom.mockReturnValue(builder)

    await rejectSubmission('sub-1', undefined, 'jane@example.com')

    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'rejected', reviewed_by: 'jane@example.com' }),
    )
  })

  it('omits reviewed_by entirely rather than writing it null when no admin is given', async () => {
    const sub = baseSubmission({ status: 'rejected' })
    const builder = chainable({ data: sub, error: null })
    mockFrom.mockReturnValue(builder)

    await rejectSubmission('sub-1')

    const call = (builder.update as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Record<string, unknown>
    expect('reviewed_by' in call).toBe(false)
  })
  it('keeps the reason it was left out, for History', async () => {
    const builder = chainable({ data: baseSubmission({ status: 'rejected' }), error: null })
    mockFrom.mockReturnValue(builder)

    await rejectSubmission('sub-1', 'philly', 'jane@example.com', 'A duplicate')

    expect(builder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'rejected', review_reason: 'A duplicate' }))
  })

  it('still leaves it out, without the reason, before migration 089 adds the column', async () => {
    const missing = chainable({ data: null, error: { message: "Could not find the 'review_reason' column of 'submission' in the schema cache" } })
    const builder = chainable({ data: baseSubmission({ status: 'rejected' }), error: null })
    mockFrom.mockReturnValueOnce(missing).mockReturnValue(builder)

    await expect(rejectSubmission('sub-1', 'philly', 'jane@example.com', 'A duplicate')).resolves.toMatchObject({ status: 'rejected' })
    const call = (builder.update as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Record<string, unknown>
    expect('review_reason' in call).toBe(false)
  })
})

describe('rejectSubmission: an item reported gone', () => {
  const removal = (m: string[]) =>
    baseSubmission({
      status: 'rejected',
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ category: 'grocery', details: { m } }) as unknown as Record<string, unknown>,
    })
  function mockFlow(sub: SubmissionRow) {
    mockFrom.mockImplementation((table: string) =>
      table === 'submission'
        ? chainable({ data: sub, error: null })
        : chainable({ data: { id: 'res-1', category: 'grocery', details: { m: ['Challah', 'Chicken'], itemGone: { m: { Chicken: '2026-10-01T14:00:00.000Z' } } } }, error: null }),
    )
    mockGetCategoryById.mockResolvedValue({ id: 'grocery', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })
    mockRpc.mockResolvedValue({ data: null, error: null })
  }

  it('rejecting the removal keeps the item, so its warning goes', async () => {
    mockFlow(removal(['Challah']))
    await rejectSubmission('sub-1')
    expect(mockRpc).toHaveBeenCalledWith('clear_item_gone', { p_id: 'res-1', p_field: 'm', p_label: 'Chicken' })
  })

  it('rejecting some other edit leaves the warning up', async () => {
    mockFlow(removal(['Challah', 'Chicken', 'Wine']))
    await rejectSubmission('sub-1')
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('a failure clearing it never fails the rejection', async () => {
    mockFlow(removal(['Challah']))
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(rejectSubmission('sub-1')).resolves.toMatchObject({ status: 'rejected' })
  })
})

// ── submitGoogleClosure: idempotency guard ──────────────────────────────────

describe('submitGoogleClosure', () => {
  it('returns null (no-op) when a pending delete already exists for this listing', async () => {
    mockFrom.mockReturnValue(chainable({ data: { id: 'existing-sub' }, error: null }))

    const result = await submitGoogleClosure('philly', 'res-1')

    expect(result).toBeNull()
  })

  it('creates a delete submission attributed to the automated job when none is pending', async () => {
    const existingCheckBuilder = chainable({ data: null, error: null })
    const resourceLookupBuilder = chainable({ data: { name: 'Old Shul', category: 'synagogue' }, error: null })
    const insertBuilder = chainable({
      data: baseSubmission({ operation: 'delete', target_id: 'res-1' }),
      error: null,
    })

    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') return resourceLookupBuilder
      submissionCalls += 1
      return submissionCalls === 1 ? existingCheckBuilder : insertBuilder
    })

    const result = await submitGoogleClosure('philly', 'res-1')

    expect(result).not.toBeNull()
    expect(insertBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: 'delete',
        target_id: 'res-1',
        payload: { name: 'Old Shul', category: 'synagogue' },
        submitted_by: { name: 'Google Places (automated)' },
      }),
    )
  })

  it('still inserts a submission (with empty payload) when the resource lookup fails', async () => {
    const existingCheckBuilder = chainable({ data: null, error: null })
    const resourceLookupBuilder = chainable({ data: null, error: { message: 'not found' } })
    const insertBuilder = chainable({
      data: baseSubmission({ operation: 'delete', target_id: 'res-1' }),
      error: null,
    })

    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') return resourceLookupBuilder
      submissionCalls += 1
      return submissionCalls === 1 ? existingCheckBuilder : insertBuilder
    })

    await submitGoogleClosure('philly', 'res-1')

    expect(insertBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ payload: {} }))
  })
})

// ── submitListingCreate / submitListingUpdate / submitListingDelete: payload shaping

describe('submitListingCreate', () => {
  it('inserts a pending create submission carrying the raw payload', async () => {
    const builder = chainable({ data: baseSubmission({}), error: null })
    mockFrom.mockReturnValue(builder)

    await submitListingCreate('philly', listingPayload({ submittedBy: { name: 'Jane' } }))

    expect(builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: 'create',
        target_type: 'listing',
        target_id: null,
        status: 'pending',
        submitted_by: { name: 'Jane' },
      }),
    )
  })
})

describe('submitListingUpdate', () => {
  it('inserts a pending update submission scoped to the target listing, with the reviewer note', async () => {
    const builder = chainable({ data: baseSubmission({ operation: 'update', target_id: 'res-1' }), error: null })
    mockFrom.mockReturnValue(builder)

    await submitListingUpdate('philly', 'res-1', listingPayload(), 'fixing the phone number', { email: 'a@b.com' })

    expect(builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: 'update',
        target_type: 'listing',
        target_id: 'res-1',
        note: 'fixing the phone number',
        submitted_by: { email: 'a@b.com' },
      }),
    )
  })
})

describe('submitListingDelete', () => {
  it('captures the target listing name + category into the payload for the notification email', async () => {
    const resourceBuilder = chainable({ data: { name: 'Some Shul', category: 'synagogue' }, error: null })
    const insertBuilder = chainable({ data: baseSubmission({}), error: null })
    mockFrom.mockImplementation((table: string) => (table === 'resource' ? resourceBuilder : insertBuilder))

    await submitListingDelete('philly', 'res-1', 'closed', { name: 'Reporter' })

    expect(insertBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: 'delete',
        target_id: 'res-1',
        payload: { name: 'Some Shul', category: 'synagogue' },
        note: 'closed',
      }),
    )
  })

  it('falls back to an empty payload when the target listing cannot be found', async () => {
    const resourceBuilder = chainable({ data: null, error: { message: 'not found' } })
    const insertBuilder = chainable({ data: baseSubmission({}), error: null })
    mockFrom.mockImplementation((table: string) => (table === 'resource' ? resourceBuilder : insertBuilder))

    await submitListingDelete('philly', 'res-1', null, null)

    expect(insertBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ payload: {} }))
  })
})

describe('approveSubmission: activity log and grocery item dates', () => {
  function groceryCategory() {
    return {
      id: 'grocery',
      label: 'Grocery',
      hasAddress: true,
      detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags', tagGroup: 'kosher_product' }],
    }
  }

  function mockFlow(sub: SubmissionRow, existing: Record<string, unknown> | null = null) {
    const submissionBuilder = chainable({ data: sub, error: null })
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    const resourceBuilder = chainable({ data: existing ?? { id: 'res-new' }, error: null })
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? submissionBuilder : approveBuilder
      }
      if (table === 'resource') return resourceBuilder
      throw new Error(`unexpected table ${table}`)
    })
    mockGetCategoryById.mockResolvedValue(groceryCategory())
    mockRecordActivity.mockResolvedValue([])
    return resourceBuilder
  }

  it('dates every item on a new listing, and logs the listing and each item', async () => {
    const sub = baseSubmission({
      operation: 'create',
      submitted_by: { email: ' Rachel@Example.com ' },
      payload: listingPayload({ category: 'grocery', details: { m: ['Challah', 'Wine'] } }) as unknown as Record<string, unknown>,
    })
    const resource = mockFlow(sub)

    await approveSubmission('sub-1')

    const written = lastCallArg(resource.insert)
    const seen = written.details.itemSeen as Record<string, Record<string, string>>
    expect(Object.keys(seen.m)).toEqual(['Challah', 'Wine'])
    expect(seen.m.Challah).toBe(written.details.confirmedAt)
    const rows = mockRecordActivity.mock.calls[0][0]
    expect(rows.map((r: { kind: string; item?: string }) => [r.kind, r.item ?? null])).toEqual([
      ['listing_added', null],
      ['item_added', 'Challah'],
      ['item_added', 'Wine'],
    ])
    expect(rows[0]).toMatchObject({ community: 'philly', source: 'submission', actorEmail: 'rachel@example.com', submissionId: 'sub-1' })
  })

  it('an edit logs what it changed, as visitors read it: new values only', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ category: 'grocery', phone: '215-555-0199', details: { m: ['Challah', 'Stew meat'] } }) as unknown as Record<string, unknown>,
    })
    mockFlow(sub, { id: 'res-1', category: 'grocery', name: 'Test Shul', anchor_id: 'community', address: '123 Main St', phone: '215-555-0100', details: { m: ['Challah'] } })

    await approveSubmission('sub-1')

    const [listing] = mockRecordActivity.mock.calls[0][0]
    expect(listing.kind).toBe('listing_edited')
    expect(listing.changes).toEqual([
      { key: 'phone', label: 'Phone', value: '215-555-0199' },
      { key: 'm', label: 'Kosher items', value: 'added Stew meat' },
    ])
  })

  it('a new place logs its short facts', async () => {
    const sub = baseSubmission({ operation: 'create', payload: listingPayload({ category: 'grocery', details: { m: ['Challah'] } }) as unknown as Record<string, unknown> })
    mockFlow(sub)

    await approveSubmission('sub-1')

    expect(mockRecordActivity.mock.calls[0][0][0]).toMatchObject({ kind: 'listing_added', changes: [{ key: 'facts', label: '', value: 'Grocery', quiet: true }] })
  })

  it('not working out what changed never fails the approval: the change says "updated"', async () => {
    const sub = baseSubmission({ operation: 'update', target_id: 'res-1', payload: listingPayload({ category: 'grocery', details: { m: ['Challah'] } }) as unknown as Record<string, unknown> })
    mockFlow(sub, { id: 'res-1', category: 'grocery', name: 'Test Shul', anchor_id: 'community', address: '123 Main St', phone: '215-555-0100', details: { m: ['Wine'] } })
    mockGetCategoryById.mockRejectedValue(new Error('categories unreachable'))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(approveSubmission('sub-1')).resolves.toMatchObject({ status: 'approved' })
    expect(mockRecordActivity.mock.calls[0][0][0]).not.toHaveProperty('changes')
  })

  it('on an edit, dates only the items it adds, keeps the rest, and drops removed ones', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({
        category: 'grocery',
        // A made-up date in the submission must never win.
        details: { m: ['Challah', 'Stew meat'], itemSeen: { m: { Challah: '2099-01-01T00:00:00.000Z' } } },
      }) as unknown as Record<string, unknown>,
    })
    const resource = mockFlow(sub, {
      id: 'res-1',
      details: { m: ['Challah', 'Wine'], itemSeen: { m: { Challah: '2026-08-11T00:00:00.000Z', Wine: '2026-08-11T00:00:00.000Z' } } },
    })

    await approveSubmission('sub-1')

    const seen = lastCallArg(resource.update).details.itemSeen as Record<string, Record<string, string>>
    expect(seen.m.Challah).toBe('2026-08-11T00:00:00.000Z')
    expect(seen.m.Wine).toBeUndefined()
    expect(Date.parse(seen.m['Stew meat'])).toBeGreaterThan(Date.parse('2026-09-01'))
    const rows = mockRecordActivity.mock.calls[0][0]
    expect(rows.map((r: { kind: string; item?: string }) => [r.kind, r.item ?? null])).toEqual([
      ['listing_edited', null],
      ['item_added', 'Stew meat'],
    ])
  })

  it('drops a made-up itemSeen even when the edit dates nothing itself', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({
        category: 'grocery',
        details: { m: ['Challah'], itemSeen: { m: { Challah: '2099-01-01T00:00:00.000Z' } } },
      }) as unknown as Record<string, unknown>,
    })
    // Challah was already there, from before items had dates.
    const resource = mockFlow(sub, { id: 'res-1', details: { m: ['Challah'] } })

    await approveSubmission('sub-1')

    expect(lastCallArg(resource.update).details.itemSeen).toBeUndefined()
  })

  it('keeps a "reported gone" on an item still listed, drops it with the item, and never takes one from a submission', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({
        category: 'grocery',
        details: { m: ['Challah', 'Steak'], itemGone: { m: { Challah: '2099-01-01T00:00:00.000Z' } } },
      }) as unknown as Record<string, unknown>,
    })
    const resource = mockFlow(sub, {
      id: 'res-1',
      details: { m: ['Challah', 'Chicken', 'Steak'], itemGone: { m: { Chicken: '2026-10-01T14:00:00.000Z', Steak: '2026-09-30T14:00:00.000Z' } } },
    })

    await approveSubmission('sub-1')

    expect(lastCallArg(resource.update).details.itemGone).toEqual({ m: { Steak: '2026-09-30T14:00:00.000Z' } })
  })

  it('keeps a dish\'s "on its menu" date while the dish stays, drops it with the dish, and never takes one from a submission', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({
        category: 'grocery',
        details: { m: ['Challah', 'Steak'], itemMenu: { m: { Challah: '2099-01-01T00:00:00.000Z' } }, menuUrl: 'https://example.com/fake' },
      }) as unknown as Record<string, unknown>,
    })
    const resource = mockFlow(sub, {
      id: 'res-1',
      details: { m: ['Challah', 'Chicken', 'Steak'], itemMenu: { m: { Chicken: '2026-10-01T14:00:00.000Z', Steak: '2026-09-30T14:00:00.000Z' } }, menuUrl: 'https://example.com/menu' },
    })

    await approveSubmission('sub-1')

    const details = lastCallArg(resource.update).details
    expect(details.itemMenu).toEqual({ m: { Steak: '2026-09-30T14:00:00.000Z' } })
    expect(details.menuUrl).toBe('https://example.com/menu')
  })

  // Oct 17: a food place's menu link is a person's to suggest in Edit
  // listing. A grocery's (above) still can't take one from a submission.
  describe('a food place\'s menu link', () => {
    const food = { id: 'restaurant', label: 'Food', hasAddress: true, detailFields: [{ key: 'dishes', label: 'Main dishes', type: 'tags', showCountInHeader: true, countLabel: 'main dish' }] }
    async function approveWith(sent: Record<string, unknown>) {
      const sub = baseSubmission({
        operation: 'update',
        target_id: 'res-1',
        payload: listingPayload({ category: 'restaurant', details: { dishes: ['Falafel'], ...sent } }) as unknown as Record<string, unknown>,
      })
      const resource = mockFlow(sub, { id: 'res-1', details: { dishes: ['Falafel'], menuUrl: 'https://judah.example/menu' } })
      mockGetCategoryById.mockResolvedValue(food)
      await approveSubmission('sub-1')
      return lastCallArg(resource.update).details
    }

    it('a sent link replaces the one it had, tidied', async () => {
      expect((await approveWith({ menuUrl: 'judah.example/new-menu' })).menuUrl).toBe('https://judah.example/new-menu')
    })

    it('"" takes it off', async () => {
      expect(await approveWith({ menuUrl: '' })).not.toHaveProperty('menuUrl')
    })

    it('an edit that doesn\'t mention it, or sends something that isn\'t a web page, leaves it', async () => {
      expect((await approveWith({})).menuUrl).toBe('https://judah.example/menu')
      expect((await approveWith({ menuUrl: 'javascript:alert(1)' })).menuUrl).toBe('https://judah.example/menu')
    })
  })

  // Oct 6: a mikvah section's own "Still right?" date (confirm_section) is
  // the visitors', never an edit's: the queue doesn't show it.
  it('keeps each section\'s confirmation date, and never takes one from a submission', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({
        category: 'mikvah',
        details: { womenTevillah: true, sectionConfirmed: { womenTevillah: '2099-01-01T00:00:00.000Z', menTevillah: '2099-01-01T00:00:00.000Z' } },
      }) as unknown as Record<string, unknown>,
    })
    const resource = mockFlow(sub, { id: 'res-1', details: { womenTevillah: true, sectionConfirmed: { womenTevillah: '2026-10-01T14:00:00.000Z' } } })

    await approveSubmission('sub-1')

    expect(lastCallArg(resource.update).details.sectionConfirmed).toEqual({ womenTevillah: '2026-10-01T14:00:00.000Z' })
  })

  it('drops a made-up sectionConfirmed from a listing that has none', async () => {
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ category: 'mikvah', details: { womenTevillah: true, sectionConfirmed: { womenTevillah: '2099-01-01T00:00:00.000Z' } } }) as unknown as Record<string, unknown>,
    })
    const resource = mockFlow(sub, { id: 'res-1', details: { womenTevillah: true } })

    await approveSubmission('sub-1')

    expect(lastCallArg(resource.update).details.sectionConfirmed).toBeUndefined()
  })

  // Oct 23: which check gave a box its date is the check's, kept across an
  // approval, and never a submitter's to say.
  it('keeps which check dated each box, and never takes one from a submission', async () => {
    const theirs = { kosher: { from: 'Keystone-K', at: '2026-10-23T11:00:00.000Z' } }
    const sub = baseSubmission({
      operation: 'update',
      target_id: 'res-1',
      payload: listingPayload({ details: { sectionFrom: { kosher: { from: 'Made up', at: '2099-01-01T00:00:00.000Z' } } } }) as unknown as Record<string, unknown>,
    })
    const resource = mockFlow(sub, { id: 'res-1', details: { sectionFrom: theirs } })
    await approveSubmission('sub-1')
    expect(lastCallArg(resource.update).details.sectionFrom).toEqual(theirs)
  })

  it('logs nothing when the approval itself fails to save', async () => {
    const sub = baseSubmission({ operation: 'create', payload: listingPayload() as unknown as Record<string, unknown> })
    mockFlow(sub)
    const failing = chainable({ data: null, error: { message: 'boom' } })
    let submissionCalls = 0
    const resource = chainable({ data: { id: 'res-new' }, error: null })
    mockFrom.mockImplementation((table: string) => {
      if (table === 'submission') {
        submissionCalls += 1
        return submissionCalls === 1 ? chainable({ data: sub, error: null }) : failing
      }
      return resource
    })

    await expect(approveSubmission('sub-1')).rejects.toThrow('Failed to mark submission approved')
    expect(mockRecordActivity).not.toHaveBeenCalled()
  })
})

describe('activityForApproval', () => {
  it('credits Google closure reports to Google, and a removal as a removal', () => {
    const sub = baseSubmission({ operation: 'delete', target_id: 'res-1', submitted_by: { name: 'Google Places (automated)' } })
    expect(activityForApproval(sub, 'res-1', [])).toEqual([
      expect.objectContaining({ kind: 'listing_removed', source: 'google', actorEmail: null, resourceId: 'res-1' }),
    ])
  })

  it('puts what changed on the listing row, never on a removal or an item', () => {
    const changes = [{ key: 'phone', label: 'Phone', value: '215-555-0199' }]
    const edit = activityForApproval(baseSubmission({ operation: 'update', target_id: 'res-1' }), 'res-1', [{ fieldKey: 'm', item: 'Wine' }], changes)
    expect(edit.map((r) => r.changes)).toEqual([changes, undefined])
    expect(activityForApproval(baseSubmission({ operation: 'delete', target_id: 'res-1' }), 'res-1', [], changes)[0]).not.toHaveProperty('changes')
  })

  it('leaves an edit with no email as "a neighbor" (no actor)', () => {
    const sub = baseSubmission({ operation: 'update', target_id: 'res-1', submitted_by: { email: 'not an email' } })
    expect(activityForApproval(sub, 'res-1', [])[0].actorEmail).toBeNull()
  })
})

// A fix to an eruv's listing (Oct 13): read against the eruv, and applied
// to its four rows only.
describe('an eruv suggestion', () => {
  const eruv = { id: 'center-city', name: 'Center City Eruv', covers: 'Center City.', website: 'https://old.example', hotline: null, alertsUrl: null, statusUrl: 'https://status.example', lineUrl: 'https://map.example' }
  const payload = { eruvId: 'center-city', name: 'Center City Eruv', covers: 'Center City.', website: 'https://new.example', hotline: '215', alertsUrl: null }
  const sub = baseSubmission({ operation: 'update', target_type: 'eruv', payload })

  it('the queue reads it against the eruv as it is now, never as a listing', async () => {
    const resource = chainable({ data: [], error: null })
    mockFrom.mockImplementation((table: string) => (table === 'submission' ? chainable({ data: [sub], error: null }) : resource))
    mockListCategories.mockResolvedValue([])
    mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [eruv] })
    const [card] = await listPendingSubmissions('philly')
    expect(card.categoryLabel).toBe('Eruv')
    expect(card.currentEruv).toEqual({ name: 'Center City Eruv', covers: 'Center City.', website: 'https://old.example', hotline: null, alertsUrl: null })
    expect(resource.in).not.toHaveBeenCalled()
  })

  it('one sent before eruvs were listings finds its eruv by the id it had (Nov 30)', async () => {
    mockFrom.mockImplementation((table: string) => (table === 'submission' ? chainable({ data: [sub], error: null }) : chainable({ data: [], error: null })))
    mockListCategories.mockResolvedValue([])
    mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [{ ...eruv, id: 'cc-uuid', legacyId: 'center-city' }] })
    const [card] = await listPendingSubmissions('philly')
    expect(card.currentEruv?.website).toBe('https://old.example')
  })

  it('approving puts its four rows on the eruv, and nothing else of it', async () => {
    let calls = 0
    const approveBuilder = chainable({ data: { ...sub, status: 'approved' }, error: null })
    mockFrom.mockImplementation((table: string) => {
      if (table !== 'submission') throw new Error(`unexpected table ${table}`)
      calls += 1
      return calls === 1 ? chainable({ data: sub, error: null }) : approveBuilder
    })
    mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [eruv] })
    mockUpdateEruv.mockResolvedValue(undefined)
    await approveSubmission('sub-1', 'philly', 'admin@example.org')
    expect(mockUpdateEruv).toHaveBeenCalledWith(
      'philly',
      'center-city',
      { covers: 'Center City.', website: 'https://new.example', hotline: '215', alertsUrl: null },
      { statusUrl: 'https://status.example', lineUrl: 'https://map.example' },
    )
    expect(approveBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'approved' }))
    expect(mockRecordActivity).not.toHaveBeenCalled()
  })

  // Oct 22, Eruv status: Use this takes only the rows its website changed,
  // so one edited since it was read isn't put back; Edit saves the admin's.
  const approveWith = async (edited: unknown, only?: string[], now: typeof eruv & { details?: Record<string, unknown> } = eruv, sent = sub, pages: unknown[] = []) => {
    let calls = 0
    const approveBuilder = chainable({ data: { ...sent, status: 'approved' }, error: null })
    mockFrom.mockImplementation(() => (++calls === 1 ? chainable({ data: structuredClone(sent), error: null }) : approveBuilder))
    mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [now] })
    mockListCategories.mockResolvedValue(pages)
    mockUpdateEruv.mockResolvedValue(undefined)
    await approveSubmission('sub-1', 'philly', 'admin@example.org', edited, only)
    return { builder: approveBuilder }
  }

  it('Use this takes only the rows it’s given', async () => {
    const { builder } = await approveWith(undefined, ['hotline'], { ...eruv, covers: 'Edited since.' })
    expect(mockUpdateEruv).toHaveBeenCalledWith('philly', 'center-city', { covers: 'Edited since.', website: 'https://old.example', hotline: '215', alertsUrl: null }, expect.anything())
    expect(builder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'approved', payload: expect.objectContaining({ hotline: '215', website: 'https://old.example' }) }))
  })

  it('Edit saves the admin’s copy, read as a visitor’s is', async () => {
    await approveWith({ covers: 'Center City.', website: 'https://old.example', hotline: '(215) 555-0100', alertsUrl: '' })
    expect(mockUpdateEruv).toHaveBeenCalledWith('philly', 'center-city', { covers: 'Center City.', website: 'https://old.example', hotline: '(215) 555-0100', alertsUrl: null }, expect.anything())
    await expect(approveWith({ covers: 'Center City.', website: 'not a site at all' })).rejects.toThrow('isn’t a web address')
  })

  // Nov 9: the Eruv page's own fields (eruvFields.ts), kept in `details`.
  const certified = { key: 'certifiedBy', label: 'Certified by', type: 'text' as const }
  const withOwn = baseSubmission({
    operation: 'update',
    target_type: 'eruv',
    payload: { ...payload, website: 'https://old.example', hotline: null, details: { certifiedBy: 'Rabbi B', hours: null }, detailFields: [certified, { key: 'hours', label: 'Hours', type: 'text' }] },
  })
  const hasOwn = { ...eruv, details: { certifiedBy: 'Rabbi A', hours: 'All day', kept: 'Untouched' } }

  it('approving puts the own fields it names on the eruv, and leaves the rest', async () => {
    await approveWith(undefined, undefined, hasOwn, withOwn)
    expect(mockUpdateEruv).toHaveBeenCalledWith('philly', 'center-city', expect.objectContaining({ details: { certifiedBy: 'Rabbi B', kept: 'Untouched' } }), expect.anything())
  })

  it('a suggestion without own fields leaves the eruv’s as they are', async () => {
    await approveWith(undefined, undefined, hasOwn)
    expect(mockUpdateEruv.mock.calls[0][2]).not.toHaveProperty('details')
  })

  it('Use this takes an own field only when it’s given', async () => {
    await approveWith(undefined, ['hours'], hasOwn, withOwn)
    expect(mockUpdateEruv).toHaveBeenCalledWith('philly', 'center-city', expect.objectContaining({ details: { certifiedBy: 'Rabbi A', kept: 'Untouched' } }), expect.anything())
  })

  it('an Edit that leaves the own fields out keeps what was sent for them', async () => {
    const page = { id: 'eruv', label: 'Eruv', kind: 'eruv', detailFields: [certified] }
    await approveWith({ covers: 'Center City.', website: 'https://old.example', hotline: '', alertsUrl: '' }, undefined, hasOwn, withOwn, [page])
    expect(mockUpdateEruv).toHaveBeenCalledWith('philly', 'center-city', expect.objectContaining({ details: { certifiedBy: 'Rabbi B', hours: 'All day', kept: 'Untouched' } }), expect.anything())
  })

  it('an eruv that’s gone can’t be approved', async () => {
    mockFrom.mockReturnValue(chainable({ data: sub, error: null }))
    mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [] })
    await expect(approveSubmission('sub-1')).rejects.toThrow('Eruv not found: center-city')
    expect(mockUpdateEruv).not.toHaveBeenCalled()
  })
})

// A new eruv (Nov 9): suggested from the Eruv page's "+", added only when an
// admin approves it, with what was suggested and where its status is posted.
describe('a new eruv suggestion', () => {
  const payload = {
    eruvId: 'overbrook', name: 'Overbrook Eruv', covers: 'Overbrook.', website: 'https://overbrookeruv.org', hotline: null, alertsUrl: null,
    details: { certifiedBy: 'Rabbi A', area: null }, statusAt: 'https://overbrookeruv.org/status', map: 'https://overbrookeruv.org/map.kml',
  }
  const sub = baseSubmission({ operation: 'create', target_type: 'eruv', target_id: null, payload })
  const approve = async (sent = sub) => {
    let calls = 0
    const approveBuilder = chainable({ data: { ...sent, status: 'approved' }, error: null })
    mockFrom.mockImplementation(() => (++calls === 1 ? chainable({ data: structuredClone(sent), error: null }) : approveBuilder))
    mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [] })
    mockListCategories.mockResolvedValue([])
    mockAddEruv.mockResolvedValue(true)
    mockUpdateEruv.mockResolvedValue(undefined)
    await approveSubmission('sub-1', 'philly', 'admin@example.org')
    // Wrapped: the builder is a thenable, so awaiting it alone hands back its data.
    return { builder: approveBuilder }
  }

  it('the queue reads it against nothing, even an eruv of its name', async () => {
    mockFrom.mockImplementation((table: string) => chainable({ data: table === 'submission' ? [sub] : [], error: null }))
    mockListCategories.mockResolvedValue([])
    mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [{ id: 'overbrook', name: 'Overbrook Eruv', covers: null, website: null, hotline: null, alertsUrl: null }] })
    const [card] = await listPendingSubmissions('philly')
    expect(card.categoryLabel).toBe('Eruv')
    expect(card.currentEruv).toBeNull()
  })

  it('approving adds it under its id, with its rows, own fields, status page and map', async () => {
    const { builder } = await approve()
    expect(mockAddEruv).toHaveBeenCalledWith('philly', 'overbrook', { name: 'Overbrook Eruv' })
    expect(mockUpdateEruv).toHaveBeenCalledWith(
      'philly',
      'overbrook',
      {
        covers: 'Overbrook.', website: 'https://overbrookeruv.org', hotline: null, alertsUrl: null,
        details: { certifiedBy: 'Rabbi A' }, statusUrl: 'https://overbrookeruv.org/status', lineUrl: 'https://overbrookeruv.org/map.kml',
      },
      { statusUrl: null, lineUrl: null },
    )
    expect(builder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'approved' }))
  })

  it('an email address is where its status emails come from, not a page', async () => {
    await approve(baseSubmission({ operation: 'create', target_type: 'eruv', target_id: null, payload: { ...payload, statusAt: 'status@overbrookeruv.org', map: null } }))
    const edit = mockUpdateEruv.mock.calls[0][2]
    expect(edit).toMatchObject({ statusEmail: 'status@overbrookeruv.org' })
    expect(edit).not.toHaveProperty('statusUrl')
    expect(edit).not.toHaveProperty('lineUrl')
  })

  it('one added since can’t be approved, and nothing of it is saved', async () => {
    mockFrom.mockReturnValue(chainable({ data: sub, error: null }))
    mockAddEruv.mockResolvedValue(false)
    await expect(approveSubmission('sub-1', 'philly')).rejects.toThrow('There’s already an eruv called Overbrook Eruv.')
    expect(mockUpdateEruv).not.toHaveBeenCalled()
  })

  it('not filled in, it isn’t left added', async () => {
    mockFrom.mockReturnValue(chainable({ data: sub, error: null }))
    mockAddEruv.mockResolvedValue(true)
    mockUpdateEruv.mockRejectedValue(new Error('Failed to save the eruv: down'))
    await expect(approveSubmission('sub-1', 'philly')).rejects.toThrow('down')
    expect(mockRemoveEruv).toHaveBeenCalledWith('philly', 'overbrook')
  })
})

// Nov 21, the save survey (6): a new category's approval used to make the
// category, then its first listing; a failed listing left an empty category
// and approving again made "label-2" beside it.
describe('approveSubmission: a new category whose first listing fails', () => {
  const payload: CategorySubmissionPayload = {
    label: 'New Category',
    firstListing: { name: 'First Place', anchorId: '', distance: null, address: '456 Oak Ave', phone: '' },
  }
  const sub = baseSubmission({ target_type: 'category', payload: payload as unknown as Record<string, unknown> })

  function tables(categoryDelete: { error: { message: string } | null }) {
    const order: string[] = []
    const categoryBuilder = chainable(categoryDelete)
    let submissionCalls = 0
    mockFrom.mockImplementation((table: string) => {
      order.push(table)
      if (table === 'submission') return chainable(++submissionCalls === 1 ? { data: structuredClone(sub), error: null } : { data: { id: 'sub-1' }, error: null })
      if (table === 'category') return categoryBuilder
      return chainable({ error: { message: 'insert refused' } })
    })
    mockCreateCategory.mockImplementation(async () => {
      order.push('createCategory')
      return { id: 'new-category' }
    })
    mockGeocode.mockImplementation(async () => {
      order.push('geocode')
      return { lat: 40, lng: -75 }
    })
    return { order, categoryBuilder }
  }

  it('takes the category back out and puts the change back to waiting', async () => {
    const { categoryBuilder } = tables({ error: null })
    await expect(approveSubmission('sub-1', 'philly')).rejects.toThrow('Failed to create first listing: insert refused')
    expect(categoryBuilder.delete).toHaveBeenCalled()
    expect(categoryBuilder.eq).toHaveBeenCalledWith('id', 'new-category')
    expect(mockReportServerError).not.toHaveBeenCalled()
  })

  it('looks up the address before claiming it', async () => {
    const { order } = tables({ error: null })
    await expect(approveSubmission('sub-1', 'philly')).rejects.toThrow()
    expect(order.indexOf('geocode')).toBeLessThan(order.indexOf('submission', 1))
  })

  it('says so when the category can’t be taken back out either', async () => {
    tables({ error: { message: 'down' } })
    await expect(approveSubmission('sub-1', 'philly')).rejects.toThrow('Failed to create first listing: insert refused')
    expect(mockReportServerError).toHaveBeenCalledWith(expect.stringContaining('new-category'), 'down')
  })
})

describe('a new eruv whose removal fails too', () => {
  it('shows the suggestion’s own error, and says the bare eruv stays', async () => {
    const payload = { eruvId: 'overbrook', name: 'Overbrook Eruv', covers: null, website: null, hotline: null, alertsUrl: null, details: {}, statusAt: null, map: null }
    mockFrom.mockReturnValue(chainable({ data: baseSubmission({ operation: 'create', target_type: 'eruv', target_id: null, payload }), error: null }))
    mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [] })
    mockListCategories.mockResolvedValue([])
    mockAddEruv.mockResolvedValue(true)
    mockUpdateEruv.mockRejectedValue(new Error('Failed to save the eruv: down'))
    mockRemoveEruv.mockRejectedValue(new Error('remove failed'))
    await expect(approveSubmission('sub-1', 'philly')).rejects.toThrow('Failed to save the eruv: down')
    expect(mockReportServerError).toHaveBeenCalledWith(expect.stringContaining('overbrook'), expect.any(Error))
  })
})

// Nov 21, the save survey (6): approving one part of an edit files a copy
// of the edit holding that part and approves it.
describe('decidePart: approving one part', () => {
  const category = { id: 'grocery', label: 'Grocery', hasAddress: true, detailFields: [{ key: 'notes', label: 'Notes', type: 'textarea' }] }
  const listing = { id: 'res-1', community_id: 'philly', category: 'grocery', name: 'Shop', address: '1 Main St', phone: '215-555-0100', status: 'approved', details: { notes: 'Old.' } }
  const edit = baseSubmission({
    operation: 'update',
    target_id: 'res-1',
    payload: listingPayload({ category: 'grocery', name: 'Shop', address: '1 Main St', phone: '215-555-0199', details: { notes: 'New.' } }) as unknown as Record<string, unknown>,
  })

  /** `submission` answers, in order: the edit, the copy's insert, then the
   *  copy's approval (read, claim, mark) and the edit's own update. */
  function tables(submission: Array<{ data?: unknown; error: { message: string } | null }>) {
    const builders: ReturnType<typeof chainable>[] = []
    let n = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') return chainable({ data: structuredClone(listing), error: null })
      const b = chainable(submission[Math.min(n++, submission.length - 1)])
      builders.push(b)
      return b
    })
    mockGetCategoryById.mockResolvedValue(category)
    mockRecordActivity.mockResolvedValue([])
    return builders
  }

  it('a copy that fails to approve is taken out while it waits, and a failure to do that is said', async () => {
    const builders = tables([
      { data: structuredClone(edit), error: null },
      { data: { id: 'copy-1' }, error: null },
      { data: null, error: null }, // the copy can't be read back: approving it fails
      { error: { message: 'down' } }, // and taking it back out fails too
    ])
    await expect(decidePart('sub-1', 'philly', 'phone', 'approved', 'admin@example.org')).rejects.toThrow()
    const cleanup = builders[3]
    expect(cleanup.delete).toHaveBeenCalled()
    expect(cleanup.eq).toHaveBeenCalledWith('status', 'pending')
    expect(mockReportServerError).toHaveBeenCalledWith(expect.stringContaining('copy-1'), 'down')
  })

  it('once the part is on the listing, a failed update of the edit itself doesn’t read as a failed approval', async () => {
    tables([
      { data: structuredClone(edit), error: null },
      { data: { id: 'copy-1' }, error: null },
      { data: { ...structuredClone(edit), id: 'copy-1' }, error: null },
      { data: { id: 'copy-1' }, error: null },
      { data: { ...structuredClone(edit), id: 'copy-1', status: 'approved' }, error: null },
      { data: null, error: { message: 'down' } },
    ])
    const out = await decidePart('sub-1', 'philly', 'phone', 'approved', 'admin@example.org')
    expect(out).toMatchObject({ whole: false, submission: { id: 'sub-1', payload: { someApproved: true } } })
    expect(mockReportServerError).toHaveBeenCalledWith(expect.stringContaining('sub-1'), 'down')
  })
})
