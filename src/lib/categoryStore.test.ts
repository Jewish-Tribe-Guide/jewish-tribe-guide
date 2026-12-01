import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// next/cache is mocked because cacheTag/cacheLife need a Next.js request
// context this plain Vitest process doesn't have — same pattern as
// communityStore.test.ts/revalidateContent.test.ts. getAdminClient is a
// minimal chainable Supabase query-builder stand-in, same as
// tagStore.test.ts/submissionStore.test.ts.
vi.mock('next/cache', () => ({
  cacheTag: () => {},
  cacheLife: () => {},
}))

function chainable(result: unknown) {
  const builder: Record<string, unknown> = {}
  const self = () => builder
  Object.assign(builder, {
    select: vi.fn(self),
    eq: vi.fn(self),
    order: vi.fn(self),
    range: vi.fn(self),
    in: vi.fn(self),
    insert: vi.fn(self),
    update: vi.fn(self),
    delete: vi.fn(self),
    single: vi.fn(self),
    maybeSingle: vi.fn(self),
    then: (resolve: (v: unknown) => void) => resolve(result),
  })
  return builder
}

// Migration 109's functions, missing unless a test says otherwise, so the
// tests above it cover the step-by-step delete a project without 109 runs.
const mockRpc = vi.hoisted(() => vi.fn())
const fnMissing = (fn: string) => ({ error: { message: `Could not find the function public.${fn}(…) in the schema cache` } })
beforeEach(() => mockRpc.mockReset().mockImplementation(async (fn: string) => fnMissing(fn)))
const mockFrom = vi.hoisted(() => vi.fn())
vi.mock('./supabase/admin', () => ({
  getAdminClient: () => ({ from: mockFrom, rpc: mockRpc }),
}))

const {
  listCategoriesUncached,
  listCategories,
  getCategoryById,
  slugify,
  createCategory,
  updateCategory,
  deleteCategory,
  categoryDeleteCounts,
} = await import('./categoryStore')

afterEach(() => {
  mockFrom.mockReset()
})

const rawRow = {
  id: 'synagogue',
  label: 'Synagogue',
  plural_label: 'Synagogues',
  icon: '🕍',
  description: 'Shuls near the hospital',
  fields: [{ key: 'kosher', label: 'Kosher', type: 'tags' as const }],
  kind: 'listing' as const,
  sort_order: 5,
  upvotes_enabled: true,
  has_address: false,
  has_phone: false,
  capabilities: { add: false },
  external_link_label: 'Website',
  external_link_url: 'https://example.com',
  card_image_url: 'https://example.com/card.png',
  card_text_color: '#fff',
  icon_image_url: null,
  active: true,
}

// ── row → config mapping (toConfig, exercised via the reads) ────────────────

describe('listCategoriesUncached', () => {
  it('maps a full row to CategoryConfig, resolving capabilities and building externalLink', async () => {
    mockFrom.mockReturnValue(chainable({ data: [rawRow], error: null }))

    const [config] = await listCategoriesUncached('philly')

    expect(config).toEqual({
      id: 'synagogue',
      label: 'Synagogue',
      pluralLabel: 'Synagogues',
      icon: '🕍',
      description: 'Shuls near the hospital',
      detailFields: rawRow.fields,
      kind: 'listing',
      sortOrder: 5,
      hasAddress: false,
      hasPhone: false,
      upvotesEnabled: true,
      // map: false despite the raw row not storing it — has_address: false
      // forces it regardless of what's stored, since nothing in an
      // addressless category can ever be geocoded onto the map. Regression
      // coverage for a real case: an admin turned "Has address" off on an
      // existing category without the (separate, capabilities-section) Map
      // checkbox ever being touched, and the stale stored `map: true`
      // still showed a filter chip for a category with zero plottable pins.
      capabilities: { add: false, edit: true, report: true, directorySearch: true, map: false },
      externalLink: { label: 'Website', url: 'https://example.com' },
      cardImageUrl: 'https://example.com/card.png',
      active: true,
      // No place_kind saved: the kind comes from the slug.
      placeKind: 'shuls',
    })
  })

  // Code deploys before migration 125 runs: an Eruv row is a page of places
  // as any, and the Map and medical rows are no pages at all.
  it('reads rows from before migration 125 as the pages they are now', async () => {
    mockFrom.mockReturnValue(chainable({
      data: [
        { ...rawRow, id: 'eruv-information', kind: 'eruv' },
        { ...rawRow, id: 'map', kind: 'map' },
        { ...rawRow, id: 'jewish-medical-resources', kind: 'medical' },
        { ...rawRow, id: 'zmanim', kind: 'zmanim' },
      ],
      error: null,
    }))
    const pages = await listCategoriesUncached('philly')
    expect(pages.map((c) => [c.id, c.kind])).toEqual([['eruv-information', 'listing'], ['zmanim', 'zmanim']])
    mockFrom.mockReturnValue(chainable({ data: { ...rawRow, id: 'map', kind: 'map' }, error: null }))
    expect(await getCategoryById('philly', 'map')).toBeNull()
  })

  it('reads a saved kind over the one the slug implies', async () => {
    mockFrom.mockReturnValue(chainable({ data: [{ ...rawRow, place_kind: 'plain' }], error: null }))
    expect((await listCategoriesUncached('philly'))[0].placeKind).toBe('plain')
    mockFrom.mockReturnValue(chainable({ data: [{ ...rawRow, place_kind: 'nonsense' }], error: null }))
    expect((await listCategoriesUncached('philly'))[0].placeKind).toBe('shuls')
  })

  it('defaults hasAddress/hasPhone to true and externalLink to null when their columns are missing/partial', async () => {
    const row = {
      ...rawRow,
      has_address: undefined,
      has_phone: undefined,
      external_link_label: null,
      external_link_url: 'https://example.com', // only one half set — still null
      fields: null,
      capabilities: null,
      upvotes_enabled: false,
    }
    mockFrom.mockReturnValue(chainable({ data: [row], error: null }))

    const [config] = await listCategoriesUncached('philly')

    expect(config.hasAddress).toBe(true)
    expect(config.hasPhone).toBe(true)
    expect(config.externalLink).toBeNull()
    expect(config.detailFields).toEqual([])
    expect(config.capabilities).toEqual({ add: true, edit: true, report: true, directorySearch: true, map: true })
    expect(config.upvotesEnabled).toBe(false)
  })

  it('throws with the Supabase error message on failure', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    await expect(listCategoriesUncached('philly')).rejects.toThrow('Failed to load categories: boom')
  })

  it('defaults active to true when the column is missing/undefined', async () => {
    mockFrom.mockReturnValue(chainable({ data: [{ ...rawRow, active: undefined }], error: null }))
    const [config] = await listCategoriesUncached('philly')
    expect(config.active).toBe(true)
  })

  it('maps active: false through', async () => {
    mockFrom.mockReturnValue(chainable({ data: [{ ...rawRow, active: false }], error: null }))
    const [config] = await listCategoriesUncached('philly')
    expect(config.active).toBe(false)
  })

  // Migration 059. Before it, the column is simply absent from the row.
  it('reads group_by as the list’s grouping, and no grouping when absent, null or unknown', async () => {
    const read = async (group_by: unknown) => {
      mockFrom.mockReturnValue(chainable({ data: [{ ...rawRow, group_by }], error: null }))
      return (await listCategoriesUncached('philly'))[0].groupBy
    }
    expect(await read({ kind: 'field', key: 'denomination' })).toEqual({ kind: 'field', key: 'denomination' })
    expect(await read(undefined)).toBeUndefined()
    expect(await read(null)).toBeUndefined()
    expect(await read({ kind: 'colour' })).toBeUndefined()
  })

  // Migration 060, the same way.
  it('reads question_card as the list’s question, and none when absent, null or unknown', async () => {
    const read = async (question_card: unknown) => {
      mockFrom.mockReturnValue(chainable({ data: [{ ...rawRow, question_card }], error: null }))
      return (await listCategoriesUncached('philly'))[0].questionCard
    }
    expect(await read({ kind: 'field', key: 't' })).toEqual({ kind: 'field', key: 't' })
    expect(await read({ kind: 'confirm' })).toEqual({ kind: 'confirm' })
    expect(await read(undefined)).toBeUndefined()
    expect(await read(null)).toBeUndefined()
    expect(await read({ kind: 'poll' })).toBeUndefined()
  })

  // Migration 061, the same way.
  it('reads walk_list as the places within a walk, and none when absent, null or unknown', async () => {
    const read = async (walk_list: unknown) => {
      mockFrom.mockReturnValue(chainable({ data: [{ ...rawRow, walk_list }], error: null }))
      return (await listCategoriesUncached('philly'))[0].walkList
    }
    // The one list stored before there could be several reads as a list of one.
    expect(await read({ categoryId: 'synagogue', maxMinutes: 30 })).toEqual([{ categoryId: 'synagogue', maxMinutes: 30 }])
    expect(await read([{ categoryId: 'restaurant', maxMinutes: 30, groupBy: 'foodType' }])).toEqual([{ categoryId: 'restaurant', maxMinutes: 30, groupBy: 'foodType' }])
    expect(await read(undefined)).toBeUndefined()
    expect(await read(null)).toBeUndefined()
    expect(await read({ categoryId: 'synagogue', maxMinutes: 90 })).toBeUndefined()
  })

  it('reads listing_parts, and none when absent, null or unknown', async () => {
    const read = async (listing_parts: unknown) => {
      mockFrom.mockReturnValue(chainable({ data: [{ ...rawRow, listing_parts }], error: null }))
      return (await listCategoriesUncached('philly'))[0].listingParts
    }
    expect(await read({ shabbos: { fields: ['eruv'] } })).toEqual({ shabbos: { fields: ['eruv'] } })
    expect(await read(undefined)).toBeUndefined()
    expect(await read(null)).toBeUndefined()
    expect(await read({ shabbos: 'yes' })).toBeUndefined()
  })
})

describe('listCategories', () => {
  // listCategories now also reads campaign_banner (to let a live campaign's
  // category through despite active: false — see this function's own doc),
  // so every test here has to answer for both tables, not just `category`.
  function mockTables(categoryRows: unknown[], bannerRows: unknown[] = []) {
    mockFrom.mockImplementation((table: string) =>
      chainable({ data: table === 'campaign_banner' ? bannerRows : categoryRows, error: null }),
    )
  }

  it('excludes inactive categories, unlike listCategoriesUncached', async () => {
    mockTables([rawRow, { ...rawRow, id: 'hidden-cat', active: false }])
    const categories = await listCategories('philly')
    expect(categories.map((c) => c.id)).toEqual(['synagogue'])
  })

  it('shows an inactive category anyway when a live campaign links to it', async () => {
    mockTables([{ ...rawRow, id: 'sukkahs', active: false }], [
      {
        id: 'sukkah-map',
        category_id: 'sukkahs',
        title: 'Sukkah Map',
        subtitle: '',
        start_date: '2020-01-01',
        end_date: '2999-01-01', // always live, regardless of when this test runs
        destination: 'map',
      },
    ])
    const categories = await listCategories('philly')
    expect(categories.map((c) => c.id)).toEqual(['sukkahs'])
  })

  it('keeps an inactive category hidden when its campaign has not started or already ended', async () => {
    mockTables([{ ...rawRow, id: 'sukkahs', active: false }], [
      {
        id: 'sukkah-map',
        category_id: 'sukkahs',
        title: 'Sukkah Map',
        subtitle: '',
        start_date: '2000-01-01',
        end_date: '2000-01-02', // long over
        destination: 'map',
      },
    ])
    const categories = await listCategories('philly')
    expect(categories).toEqual([])
  })
})

describe('getCategoryById', () => {
  it('returns null when no row matches (not found is not an error)', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: null }))
    expect(await getCategoryById('philly', 'missing')).toBeNull()
  })

  it('throws with the Supabase error message on failure', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    await expect(getCategoryById('philly', 'synagogue')).rejects.toThrow('Failed to load category: boom')
  })
})

// ── slugify ──────────────────────────────────────────────────────────────────

describe('slugify', () => {
  it('lowercases, trims, and collapses non-alphanumerics to single hyphens', () => {
    expect(slugify('Car Repair')).toBe('car-repair')
    expect(slugify('  Kosher  Grocery!! Store  ')).toBe('kosher-grocery-store')
  })

  it('strips leading/trailing hyphens produced by punctuation at the edges', () => {
    expect(slugify('-- Hello --')).toBe('hello')
  })
})

// ── createCategory ───────────────────────────────────────────────────────────

describe('createCategory', () => {
  it('rejects a listing category whose slug collides with a reserved route', async () => {
    await expect(createCategory('philly', { label: 'Map' })).rejects.toThrow()
  })

  it('allows a non-listing (singleton) kind to slugify to a reserved word like "zmanim"', async () => {
    mockFrom.mockImplementation(() => chainable({ data: null, error: null }))
    // First call in the uniqueness loop returns no existing row → id stays 'zmanim'.
    const insertBuilder = chainable({ data: { ...rawRow, id: 'zmanim', kind: 'zmanim' }, error: null })
    let call = 0
    mockFrom.mockImplementation(() => {
      call += 1
      return call === 1 ? chainable({ data: null, error: null }) : insertBuilder
    })

    const result = await createCategory('philly', { label: 'Zmanim', kind: 'zmanim' })
    expect(result.id).toBe('zmanim')
  })

  it('appends -2, -3, ... until it finds an id with no existing row', async () => {
    let checkCall = 0
    const insertBuilder = chainable({ data: { ...rawRow, id: 'synagogue-3' }, error: null })
    mockFrom.mockImplementation(() => {
      checkCall += 1
      // 'synagogue' and 'synagogue-2' both taken, 'synagogue-3' free.
      if (checkCall === 1) return chainable({ data: { id: 'synagogue' }, error: null })
      if (checkCall === 2) return chainable({ data: { id: 'synagogue-2' }, error: null })
      if (checkCall === 3) return chainable({ data: null, error: null })
      return insertBuilder
    })

    const result = await createCategory('philly', { label: 'Synagogue' })
    expect(insertBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'synagogue-3' }))
    expect(result.id).toBe('synagogue-3')
  })

  it('surfaces a friendly message when a singleton kind already exists (unique-constraint violation)', async () => {
    mockFrom.mockImplementation(() =>
      chainable({ data: null, error: null }),
    )
    let call = 0
    mockFrom.mockImplementation(() => {
      call += 1
      if (call === 1) return chainable({ data: null, error: null }) // uniqueness check
      return chainable({ data: null, error: { code: '23505', message: 'duplicate key' } })
    })

    await expect(createCategory('philly', { label: 'Zmanim', kind: 'zmanim' })).rejects.toThrow('A Zmanim category already exists.')
  })

  it('surfaces the raw error for a non-singleton insert failure', async () => {
    let call = 0
    mockFrom.mockImplementation(() => {
      call += 1
      if (call === 1) return chainable({ data: null, error: null })
      return chainable({ data: null, error: { code: '99999', message: 'db exploded' } })
    })

    await expect(createCategory('philly', { label: 'Some Category' })).rejects.toThrow(
      'Failed to create category: db exploded',
    )
  })

  // An admin-chosen slug (typed directly into the editor's new URL-slug
  // field — see CategoryEditor) is used as-is, not silently deduped with a
  // "-2" suffix the way a label-derived default is: they explicitly picked
  // it, so a collision should be a clear error to fix, not a surprise swap.
  it('uses an explicit id as-is instead of deriving one from the label', async () => {
    let call = 0
    const insertBuilder = chainable({ data: { ...rawRow, id: 'food-truck' }, error: null })
    mockFrom.mockImplementation(() => {
      call += 1
      if (call === 1) return chainable({ data: null, error: null }) // no collision
      return insertBuilder
    })

    const result = await createCategory('philly', { label: 'Food', id: 'food-truck' })
    expect(insertBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'food-truck' }))
    expect(result.id).toBe('food-truck')
  })

  it('rejects an explicit id already used by another category, rather than deduping it', async () => {
    mockFrom.mockImplementation(() => chainable({ data: { id: 'food' }, error: null }))
    await expect(createCategory('philly', { label: 'Food', id: 'food' })).rejects.toThrow(
      '"food" is already used by another category.',
    )
  })

  it('rejects an explicit id that is a reserved/invalid slug', async () => {
    await expect(createCategory('philly', { label: 'Map Alternative', id: 'map' })).rejects.toThrow()
  })

  it('applies defaults: hasAddress/hasPhone true, upvotesEnabled false, icon falls back to the default', async () => {
    let call = 0
    const insertBuilder = chainable({ data: rawRow, error: null })
    mockFrom.mockImplementation(() => {
      call += 1
      return call === 1 ? chainable({ data: null, error: null }) : insertBuilder
    })

    await createCategory('philly', { label: 'Synagogue' })

    expect(insertBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        has_address: true,
        has_phone: true,
        upvotes_enabled: false,
        icon: '📋',
        sort_order: 100,
        active: true,
      }),
    )
  })

  // The create-time visibility toggle (CategoryEditor's isNew-only checkbox)
  // depends on this: without it, a category can only be created active and
  // hidden as a second, separate request — a real window where it's briefly
  // public. See AGENTS.md's testing conventions: this failed against the
  // pre-fix createCategory (no `active` in its input type at all, so the
  // insert always fell through to the DB's `default true`) before the field
  // was added to the input type and the inserted row.
  it('passes active: false through to the inserted row when explicitly set', async () => {
    let call = 0
    const insertBuilder = chainable({ data: { ...rawRow, active: false }, error: null })
    mockFrom.mockImplementation(() => {
      call += 1
      return call === 1 ? chainable({ data: null, error: null }) : insertBuilder
    })

    const result = await createCategory('philly', { label: 'Sukkahs', active: false })

    expect(insertBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ active: false }))
    expect(result.active).toBe(false)
  })
})

// ── updateCategory ───────────────────────────────────────────────────────────

describe('updateCategory', () => {
  it('is a no-op read (getCategoryById) when the patch has no keys set', async () => {
    mockFrom.mockReturnValue(chainable({ data: rawRow, error: null }))

    const result = await updateCategory('philly', 'synagogue', {})

    expect(result?.id).toBe('synagogue')
    // Only the read path (select/maybeSingle), never .update().
  })

  it('only writes the columns present in the patch', async () => {
    const builder = chainable({ data: rawRow, error: null })
    mockFrom.mockReturnValue(builder)

    await updateCategory('philly', 'synagogue', { label: '  New Label  ' })

    expect(builder.update).toHaveBeenCalledWith({ label: 'New Label' })
  })

  it('writes group_by only when the patch has a grouping, so saves work before migration 059', async () => {
    const builder = chainable({ data: rawRow, error: null })
    mockFrom.mockReturnValue(builder)

    await updateCategory('philly', 'synagogue', { label: 'Shuls' })
    expect(builder.update).toHaveBeenLastCalledWith({ label: 'Shuls' })
    await updateCategory('philly', 'synagogue', { groupBy: { kind: 'open' } })
    expect(builder.update).toHaveBeenLastCalledWith({ group_by: { kind: 'open' } })
    await updateCategory('philly', 'synagogue', { groupBy: null })
    expect(builder.update).toHaveBeenLastCalledWith({ group_by: null })
  })

  it('writes question_card only when the patch has a question, so saves work before migration 060', async () => {
    const builder = chainable({ data: rawRow, error: null })
    mockFrom.mockReturnValue(builder)

    await updateCategory('philly', 'synagogue', { label: 'Shuls' })
    expect(builder.update).toHaveBeenLastCalledWith({ label: 'Shuls' })
    await updateCategory('philly', 'synagogue', { questionCard: { kind: 'confirm' } })
    expect(builder.update).toHaveBeenLastCalledWith({ question_card: { kind: 'confirm' } })
    await updateCategory('philly', 'synagogue', { questionCard: null })
    expect(builder.update).toHaveBeenLastCalledWith({ question_card: null })
  })

  it('writes walk_list only when the patch has one, so saves work before migration 061', async () => {
    const builder = chainable({ data: rawRow, error: null })
    mockFrom.mockReturnValue(builder)

    await updateCategory('philly', 'hotel', { label: 'Hotels' })
    expect(builder.update).toHaveBeenLastCalledWith({ label: 'Hotels' })
    await updateCategory('philly', 'hotel', { walkList: [{ categoryId: 'synagogue', maxMinutes: 30 }] })
    expect(builder.update).toHaveBeenLastCalledWith({ walk_list: [{ categoryId: 'synagogue', maxMinutes: 30 }] })
    await updateCategory('philly', 'hotel', { walkList: null })
    expect(builder.update).toHaveBeenLastCalledWith({ walk_list: null })
    // No lists is none, not an empty array.
    await updateCategory('philly', 'hotel', { walkList: [] })
    expect(builder.update).toHaveBeenLastCalledWith({ walk_list: null })
  })

  it('writes listing_parts only when the patch has them, and none as null (migration 066)', async () => {
    const builder = chainable({ data: rawRow, error: null })
    mockFrom.mockReturnValue(builder)

    await updateCategory('philly', 'hospital', { label: 'Hospitals' })
    expect(builder.update).toHaveBeenLastCalledWith({ label: 'Hospitals' })
    await updateCategory('philly', 'hospital', { listingParts: { shabbos: { fields: ['eruv'] } } })
    expect(builder.update).toHaveBeenLastCalledWith({ listing_parts: { shabbos: { fields: ['eruv'] } } })
    await updateCategory('philly', 'hospital', { listingParts: {} })
    expect(builder.update).toHaveBeenLastCalledWith({ listing_parts: null })
  })

  it('writes active when present in the patch', async () => {
    const builder = chainable({ data: rawRow, error: null })
    mockFrom.mockReturnValue(builder)

    await updateCategory('philly', 'synagogue', { active: false })

    expect(builder.update).toHaveBeenCalledWith({ active: false })
  })

  it('scopes the update by both community and id', async () => {
    const builder = chainable({ data: rawRow, error: null })
    mockFrom.mockReturnValue(builder)

    await updateCategory('philly', 'synagogue', { sortOrder: 3 })

    expect(builder.eq).toHaveBeenCalledWith('community_id', 'philly')
    expect(builder.eq).toHaveBeenCalledWith('id', 'synagogue')
  })

  it('clears externalLink entirely when set to null', async () => {
    const builder = chainable({ data: rawRow, error: null })
    mockFrom.mockReturnValue(builder)

    await updateCategory('philly', 'synagogue', { externalLink: null })

    expect(builder.update).toHaveBeenCalledWith({ external_link_label: null, external_link_url: null })
  })

  it('returns null when no row matches the id/community scope', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: null }))
    expect(await updateCategory('philly', 'missing', { label: 'X' })).toBeNull()
  })

  it('throws with the Supabase error message on failure', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    await expect(updateCategory('philly', 'synagogue', { label: 'X' })).rejects.toThrow(
      'Failed to update category: boom',
    )
  })
})

// ── deleteCategory ───────────────────────────────────────────────────────────

describe('deleteCategory — a page with a Status field (Nov 4, Nov 30)', () => {
  // The status watch's website watches are kept under its own name, not on
  // a listing: deleting the Eruv without them left them reading the
  // websites of eruvim nothing showed. Since Nov 30 any page with a Status
  // field is that page, and it takes only the watches of its own places'
  // websites: one another page's place shares stays. The old eruv table is
  // dropped (migration 124), so nothing may read or delete it. Each
  // place's website is its own page's Website field, whatever it's keyed
  // (tracker 110): here 'site' on the status page, 'website' on the shuls'.
  const statusRow = {
    id: 'eruv-information', community_id: 'philly', kind: 'listing', label: 'Eruv', plural_label: 'Eruv',
    fields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }, { key: 'site', label: 'Website', type: 'url' }],
  }
  const shulRow = { id: 'synagogue', community_id: 'philly', kind: 'listing', label: 'Shul', plural_label: 'Shuls', fields: [{ key: 'website', label: 'Website', type: 'url' }] }
  const places = [
    { category: 'eruv-information', details: { site: 'https://ucityeruv.org/' } },
    { category: 'eruv-information', details: { site: 'https://shared.org/' } },
    { category: 'synagogue', details: { website: 'https://shared.org/' } },
  ]
  const watches = [
    { id: 'w-own', url: 'https://ucityeruv.org/' },
    { id: 'w-shared', url: 'https://shared.org/' },
  ]
  function statusTables(deleted: string[], read: string[] = [], rows: unknown[] = [statusRow, shulRow]) {
    const inIds: unknown[] = []
    mockFrom.mockImplementation((table: string) => {
      read.push(table)
      const b = chainable(
        table === 'category' ? { data: rows, error: null } : table === 'resource' ? { count: 5, data: places, error: null } : { data: watches, error: null },
      )
      b.delete = vi.fn(() => {
        deleted.push(table)
        return b
      })
      b.in = vi.fn((_: string, ids: unknown) => {
        inIds.push(ids)
        return b
      })
      return b
    })
    return inIds
  }

  it('takes its listings and its own places’ website watches with it, before the category', async () => {
    const deleted: string[] = []
    const inIds = statusTables(deleted)
    expect(await deleteCategory('philly', 'eruv-information')).toEqual({ listings: 5, watches: 1 })
    expect(deleted).toEqual(['watch', 'resource', 'category'])
    expect(inIds).toEqual([['w-own']])
  })

  it('a dry count deletes nothing, and never asks the old eruv table', async () => {
    const deleted: string[] = []
    const read: string[] = []
    statusTables(deleted, read)
    expect(await categoryDeleteCounts('philly', 'eruv-information')).toEqual({ listings: 5, watches: 1 })
    expect(deleted).toEqual([])
    expect(read).not.toContain('eruv')
  })

  it('a page without a Status field leaves the watches alone', async () => {
    const deleted: string[] = []
    statusTables(deleted, [], [statusRow, { ...shulRow, fields: [] }])
    expect(await deleteCategory('philly', 'synagogue')).toEqual({ listings: 5, watches: 0 })
    expect(deleted).toEqual(['resource', 'category'])
  })
})

describe('deleteCategory', () => {
  it('deletes the listings before the category (no DB cascade), returning the listing count', async () => {
    const calls: string[] = []
    mockFrom.mockImplementation((table: string) => {
      calls.push(table)
      if (table === 'resource') return chainable({ count: 3, error: null, data: null })
      return chainable({ error: null })
    })

    const result = await deleteCategory('philly', 'synagogue')

    expect(result).toEqual({ listings: 3, watches: 0 })
    // resource must be touched (count + delete) before category is deleted.
    expect(calls.lastIndexOf('category')).toBeGreaterThan(calls.lastIndexOf('resource'))
  })

  it('defaults to 0 listings when count is null', async () => {
    mockFrom.mockImplementation((table: string) =>
      table === 'resource' ? chainable({ count: null, error: null, data: null }) : chainable({ error: null }),
    )
    expect(await deleteCategory('philly', 'synagogue')).toEqual({ listings: 0, watches: 0 })
  })

  it('throws and stops before deleting the category if removing its listings fails', async () => {
    let categoryDeleteCalled = false
    mockFrom.mockImplementation((table: string) => {
      if (table === 'resource') {
        const b = chainable({ count: 1, error: { message: 'fk violation' }, data: null })
        return b
      }
      const b = chainable({ error: null, data: null })
      b.delete = vi.fn(() => {
        categoryDeleteCalled = true
        return b
      })
      return b
    })

    await expect(deleteCategory('philly', 'synagogue')).rejects.toThrow(
      "Failed to delete the category's listings: fk violation",
    )
    expect(categoryDeleteCalled).toBe(false)
  })

  it('throws when deleting the category row itself fails', async () => {
    mockFrom.mockImplementation((table: string) =>
      table === 'resource'
        ? chainable({ count: 0, error: null, data: null })
        : chainable({ error: { message: 'category fk violation' } }),
    )
    await expect(deleteCategory('philly', 'synagogue')).rejects.toThrow(
      'Failed to delete category: category fk violation',
    )
  })
})

// Before migration 088 a kind the web address doesn't say can't be stored;
// the admin is told which address keeps it, not the database's words
// (found walking a new community through its setup, Oct 29).
describe('a kind before place_kind exists', () => {
  const missing = { code: 'PGRST204', message: "Could not find the 'place_kind' column of 'category' in the schema cache" }

  it('creating says which web address keeps the kind', async () => {
    let call = 0
    mockFrom.mockImplementation(() => {
      call += 1
      return call === 1 ? chainable({ data: null, error: null }) : chainable({ data: null, error: missing })
    })
    await expect(createCategory('riverton', { label: 'Food Establishments', placeKind: 'food' })).rejects.toThrow(
      'Food can’t be saved with this web address yet. A web address of “food” keeps it.',
    )
  })

  it('changing it says the same', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: missing }))
    await expect(updateCategory('riverton', 'places-to-pray', { placeKind: 'shuls' })).rejects.toThrow('A web address of “shuls” keeps it.')
  })

  it('a kind’s own name is an address that says it', async () => {
    const { placeKindFromSlug, PLACE_KIND_INFO } = await import('./placeKinds')
    for (const kind of Object.keys(PLACE_KIND_INFO).filter((k) => k !== 'plain')) expect(placeKindFromSlug(kind)).toBe(kind)
  })
})

describe('deleteCategory — in one step, once 109 has run (Nov 21)', () => {
  function tables(deleted: string[], kind: string) {
    mockFrom.mockImplementation((table: string) => {
      const counts: Record<string, number> = { resource: 2, watch: 3 }
      const b = chainable(table === 'category' ? { data: [{ id: 'synagogue', kind, fields: [] }], error: null } : { count: counts[table], data: null, error: null })
      b.delete = vi.fn(() => {
        deleted.push(table)
        return b
      })
      return b
    })
  }

  // Never p_eruv (Nov 30): it took every status watch, another page's
  // included. A page's own go first, by id (above).
  it('hands the listings and the page to delete_category, never every status watch', async () => {
    const deleted: string[] = []
    tables(deleted, 'listing')
    mockRpc.mockResolvedValue({ error: null })
    expect(await deleteCategory('philly', 'synagogue')).toEqual({ listings: 2, watches: 0 })
    expect(mockRpc).toHaveBeenCalledWith('delete_category', { p_community: 'philly', p_id: 'synagogue', p_eruv: false, p_watch_creator: 'eruv website' })
    expect(deleted).toEqual([])
  })

  it('a failure there throws and falls back to nothing: no table is touched', async () => {
    const deleted: string[] = []
    tables(deleted, 'listing')
    mockRpc.mockResolvedValue({ error: { message: 'deadlock detected' } })
    await expect(deleteCategory('philly', 'synagogue')).rejects.toThrow('Failed to delete category: deadlock detected')
    expect(mockRpc).toHaveBeenCalledWith('delete_category', expect.objectContaining({ p_eruv: false }))
    expect(deleted).toEqual([])
  })
})
