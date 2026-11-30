import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// next/cache is mocked because cacheTag/cacheLife need a Next.js request
// context this plain Vitest process doesn't have — same pattern as
// revalidateContent.test.ts. getAdminClient is mocked with a minimal
// chainable Supabase query-builder stand-in, same as tagStore.test.ts/
// voteStore.test.ts.
vi.mock('next/cache', () => ({
  cacheTag: () => {},
  cacheLife: () => {},
}))

function chainable(result: unknown) {
  const builder: Record<string, unknown> = {}
  const self = () => builder
  Object.assign(builder, {
    select: vi.fn(self),
    order: vi.fn(self),
    eq: vi.fn(self),
    insert: vi.fn(self),
    update: vi.fn(self),
    delete: vi.fn(self),
    single: vi.fn(self),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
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
  listCommunities,
  getDefaultCommunity,
  resolveCommunity,
  communitySlugFromRequest,
  createCommunity,
  deleteCommunity,
  removeUnfinishedCommunity,
  COMMUNITY_SCOPED_TABLES,
  getCommunityAdminEmails,
  getCommunityNotifyRecipients,
  getAdminNotifyPreference,
  setAdminNotifyPreference,
  getReviewActionRecipients,
  getAdminReviewNotifyPreference,
  setAdminReviewNotifyPreference,
  listCommunityAdminEmails,
  setCommunityEmailLists,
  removeCommunityAdminEmail,
  addCommunityAdminEmail,
  setCommunityVisibility,
  setCommunityDefaultLocation,
  getCommunityDefaultLocation,
  listCommunityVisibility,
  listCommunityPreviewTokens,
  getCommunityPreviewToken,
  CONFIG_COMMUNITY_SLUG,
} = await import('./communityStore')

afterEach(() => {
  mockFrom.mockReset()
})

const philly = {
  slug: 'philly',
  name: 'Philadelphia Jewish Community',
  short_name: 'PJC',
  tagline: 'Tagline',
  mission: 'Mission',
  manifest_description: 'Manifest',
  region: 'Philadelphia',
  timezone: 'America/New_York',
  map_center: { lat: 39.95, lng: -75.16 },
  theme_color: '#1d4ed8',
  background_color: '#f8fafc',
  features: { volunteer: true },
  ui: { search: { directory: true } },
  sort_order: 0,
  is_default: true,
}

const baltimore = { ...philly, slug: 'baltimore', name: 'Baltimore', is_default: false, sort_order: 1 }

describe('listCommunities', () => {
  it('maps real rows into Community shape (snake_case -> camelCase)', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))

    const result = await listCommunities()

    expect(result).toEqual([
      {
        slug: 'philly',
        name: 'Philadelphia Jewish Community',
        shortName: 'PJC',
        mission: 'Mission',
        manifestDescription: 'Manifest',
        region: 'Philadelphia',
        timezone: 'America/New_York',
        mapCenter: { lat: 39.95, lng: -75.16 },
        themeColor: '#1d4ed8',
        backgroundColor: '#f8fafc',
        features: { volunteer: true },
        ui: { search: { directory: true } },
        sortOrder: 0,
        isDefault: true,
      },
    ])
  })

  it('falls back to the config community when the table is empty', async () => {
    mockFrom.mockReturnValue(chainable({ data: [], error: null }))
    const result = await listCommunities()
    expect(result).toEqual([expect.objectContaining({ slug: CONFIG_COMMUNITY_SLUG, isDefault: true })])
  })

  it('falls back to the config community when the table isn’t there yet', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'relation "public.community" does not exist' } }))
    const result = await listCommunities()
    expect(result).toEqual([expect.objectContaining({ slug: CONFIG_COMMUNITY_SLUG, isDefault: true })])
  })

  // A fallback returned here was cached for days: every other community's
  // pages went to the default after one blip (Nov 20, the health sweep).
  // Thrown, 'use cache' keeps nothing and the next request asks again.
  it('throws on a Supabase error, so the fallback is never cached', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'down' } }))
    await expect(listCommunities()).rejects.toThrow('Couldn’t list the communities: down')
  })

  it('throws when the query throws outright', async () => {
    mockFrom.mockImplementation(() => {
      throw new Error('connection refused')
    })
    await expect(listCommunities()).rejects.toThrow('connection refused')
  })
})

describe('getDefaultCommunity', () => {
  it('returns the row flagged is_default, even if it is not first', async () => {
    mockFrom.mockReturnValue(chainable({ data: [baltimore, philly], error: null }))
    const result = await getDefaultCommunity()
    expect(result.slug).toBe('philly')
  })

  it('falls back to the first community when none is flagged default', async () => {
    const noDefault = { ...philly, is_default: false }
    mockFrom.mockReturnValue(chainable({ data: [noDefault, baltimore], error: null }))
    const result = await getDefaultCommunity()
    expect(result.slug).toBe('philly')
  })
})

describe('resolveCommunity', () => {
  it('returns the community matching the requested slug', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly, baltimore], error: null }))
    const result = await resolveCommunity('baltimore')
    expect(result.slug).toBe('baltimore')
  })

  it('falls back to the default community for an unknown slug', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly, baltimore], error: null }))
    const result = await resolveCommunity('nonexistent')
    expect(result.slug).toBe('philly')
  })

  it('falls back to the default community when no slug is given', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly, baltimore], error: null }))
    const result = await resolveCommunity(null)
    expect(result.slug).toBe('philly')
  })
})

describe('createCommunity', () => {
  const validInput = {
    slug: 'baltimore',
    name: 'Baltimore Jewish Community',
    mission: 'A guide to Jewish Baltimore.',
    region: 'Baltimore',
    timezone: 'America/New_York',
    mapCenter: { lat: 39.369, lng: -76.715 },
    themeColor: '#1d4ed8',
    backgroundColor: '#f8fafc',
    adminEmails: ['rivka@example.com'],
  }

  it('never makes one with no admin', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, adminEmails: [] })).rejects.toThrow('A community needs at least one admin.')
    await expect(createCommunity({ ...validInput, adminEmails: undefined })).rejects.toThrow('A community needs at least one admin.')
  })

  it('rejects a slug that collides with a reserved route', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, slug: 'admin' })).rejects.toThrow()
  })

  it('rejects a slug already used by another community', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, slug: 'philly' })).rejects.toThrow(
      '"philly" is already in use by another community.',
    )
  })

  it('rejects an invalid brand color', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, themeColor: 'blue' })).rejects.toThrow(
      'Brand color must be a hex value',
    )
  })

  it('rejects an invalid background color', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, backgroundColor: 'not-a-color' })).rejects.toThrow(
      'Background color must be a hex value',
    )
  })

  it('rejects an invalid timezone', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, timezone: 'Mars/Olympus_Mons' })).rejects.toThrow(
      'is not a valid timezone',
    )
  })

  it('rejects an out-of-range latitude', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, mapCenter: { lat: 200, lng: 0 } })).rejects.toThrow(
      'latitude must be between -90 and 90',
    )
  })

  it('rejects an out-of-range longitude', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, mapCenter: { lat: 0, lng: 200 } })).rejects.toThrow(
      'longitude must be between -180 and 180',
    )
  })

  it('rejects a blank name', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly], error: null }))
    await expect(createCommunity({ ...validInput, name: '   ' })).rejects.toThrow('Community name is required.')
  })

  it('inserts with sortOrder one past the current max, is_default and visible false, and maps the returned row', async () => {
    const insertedRow = {
      slug: 'baltimore',
      name: 'Baltimore Jewish Community',
      short_name: 'Baltimore Jewish Community',
      tagline: 'Guide for residents & visitors',
      mission: 'A guide to Jewish Baltimore.',
      manifest_description: 'A guide to Jewish Baltimore.',
      region: 'Baltimore',
      timezone: 'America/New_York',
      map_center: { lat: 39.369, lng: -76.715 },
      theme_color: '#1d4ed8',
      background_color: '#f8fafc',
      features: {},
      ui: {},
      sort_order: 10,
      is_default: false,
      visible: false,
    }
    const listBuilder = chainable({ data: [philly], error: null })
    const insertBuilder = chainable({ data: insertedRow, error: null })
    mockFrom.mockReturnValueOnce(listBuilder).mockReturnValueOnce(insertBuilder)

    const result = await createCommunity(validInput)

    expect(insertBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'baltimore', sort_order: 10, is_default: false, visible: false }),
    )
    expect(result.slug).toBe('baltimore')
    expect(result.sortOrder).toBe(10)
    expect(result.isDefault).toBe(false)
    expect(result.visible).toBe(false)
  })

  it('throws with the Supabase error message on insert failure', async () => {
    const listBuilder = chainable({ data: [philly], error: null })
    const insertBuilder = chainable({ data: null, error: { message: 'other failure', code: '23514' } })
    mockFrom.mockReturnValueOnce(listBuilder).mockReturnValueOnce(insertBuilder)

    await expect(createCommunity(validInput)).rejects.toThrow('Failed to create community: other failure')
  })

  // The uniqueness check above reads the cached listCommunities() — proven
  // stale by the clone-dropdown bug this same staleness caused elsewhere —
  // so two creations for the same slug can both pass it and race to the
  // insert. The DB's own primary-key constraint (code 23505) still stops
  // the duplicate row; this just re-maps that into the same friendly
  // message a normal "already taken" rejection gets, instead of leaking
  // Postgres's constraint-violation text.
  it('re-maps a Postgres unique-violation on insert to the friendly "already in use" message', async () => {
    const listBuilder = chainable({ data: [philly], error: null })
    const insertBuilder = chainable({
      data: null,
      error: { message: 'duplicate key value violates unique constraint "community_pkey"', code: '23505' },
    })
    mockFrom.mockReturnValueOnce(listBuilder).mockReturnValueOnce(insertBuilder)

    await expect(createCommunity(validInput)).rejects.toThrow('"baltimore" is already in use by another community.')
  })
})

describe('deleteCommunity', () => {
  it('refuses to delete the default community', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly, baltimore], error: null }))
    await expect(deleteCommunity('philly')).rejects.toThrow('The default community cannot be deleted.')
    // Never got past the list-and-check — no delete call was made at all.
    expect(mockFrom).toHaveBeenCalledTimes(1)
  })

  it('refuses to delete the only remaining community, even if not default', async () => {
    const soleNonDefault = { ...baltimore, is_default: false }
    mockFrom.mockReturnValue(chainable({ data: [soleNonDefault], error: null }))
    await expect(deleteCommunity('baltimore')).rejects.toThrow('Cannot delete the only remaining community.')
    expect(mockFrom).toHaveBeenCalledTimes(1)
  })

  it('rejects a slug that is not a real community', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly, baltimore], error: null }))
    await expect(deleteCommunity('nonexistent')).rejects.toThrow('"nonexistent" is not a real community.')
  })

  it('deletes every community-scoped table, then the community row itself', async () => {
    const calls: string[] = []
    mockFrom.mockImplementation((table: string) => {
      calls.push(table)
      return table === 'community' && calls.length === 1
        ? chainable({ data: [philly, baltimore], error: null }) // the initial listCommunities()
        : chainable({ error: null })
    })

    await deleteCommunity('baltimore')

    // listCommunities() first, then every community-scoped table, then the
    // community row itself last — order matters here only in that the
    // community row must go last (deleting it first would leave nothing to
    // scope the content deletes against, were a real FK ever added later).
    expect(calls[0]).toBe('community')
    expect(calls.slice(1)).toEqual([...COMMUNITY_SCOPED_TABLES, 'community'])
  })

  // Migration 113 (Nov 21): a category with listings in it can't be deleted
  // (resource_category_fk), so where delete_community isn't there, one table
  // at a time has to take the listings first. The rest cascade from the
  // community, category, form or listing they point at.
  it('deletes the listings before their categories', () => {
    expect(COMMUNITY_SCOPED_TABLES.indexOf('resource')).toBeLessThan(COMMUNITY_SCOPED_TABLES.indexOf('category'))
  })

  it('scopes every table delete to the given community, and the final delete by slug', async () => {
    const builders: ReturnType<typeof chainable>[] = []
    let call = 0
    mockFrom.mockImplementation(() => {
      call += 1
      const builder = call === 1 ? chainable({ data: [philly, baltimore], error: null }) : chainable({ error: null })
      builders.push(builder)
      return builder
    })

    await deleteCommunity('baltimore')

    // builders[1..n] are the community-scoped table deletes, the last is the community row itself.
    const n = COMMUNITY_SCOPED_TABLES.length
    for (const builder of builders.slice(1, n + 1)) {
      expect(builder.eq).toHaveBeenCalledWith('community_id', 'baltimore')
    }
    expect(builders[n + 1]!.eq).toHaveBeenCalledWith('slug', 'baltimore')
  })

  it('throws with the Supabase error message when a content table fails to delete', async () => {
    let call = 0
    mockFrom.mockImplementation(() => {
      call += 1
      if (call === 1) return chainable({ data: [philly, baltimore], error: null })
      if (call === 2) return chainable({ error: { message: 'boom' } }) // first scoped table: 'resource'
      return chainable({ error: null })
    })

    await expect(deleteCommunity('baltimore')).rejects.toThrow('Failed to delete resource rows: boom')
  })

  it('throws with the Supabase error message when deleting the community row itself fails', async () => {
    let call = 0
    mockFrom.mockImplementation(() => {
      call += 1
      if (call === 1) return chainable({ data: [philly, baltimore], error: null })
      if (call === COMMUNITY_SCOPED_TABLES.length + 2) return chainable({ error: { message: 'boom' } }) // the final community-row delete
      return chainable({ error: null })
    })

    await expect(deleteCommunity('baltimore')).rejects.toThrow('Failed to delete community: boom')
  })

  it('skips a table whose migration has not been run yet, and still deletes the rest', async () => {
    const calls: string[] = []
    mockFrom.mockImplementation((table: string) => {
      calls.push(table)
      if (table === 'community' && calls.length === 1) return chainable({ data: [philly, baltimore], error: null })
      if (table === 'newsletter_setup') {
        return chainable({ error: { message: "Could not find the table 'public.newsletter_setup' in the schema cache" } })
      }
      return chainable({ error: null })
    })

    await deleteCommunity('baltimore')
    expect(calls.at(-1)).toBe('community')
  })

  it('does not skip a missing-table error that names a different table', async () => {
    let call = 0
    mockFrom.mockImplementation(() => {
      call += 1
      if (call === 1) return chainable({ data: [philly, baltimore], error: null })
      if (call === 2) return chainable({ error: { message: 'relation "public.something_else" does not exist' } })
      return chainable({ error: null })
    })

    await expect(deleteCommunity('baltimore')).rejects.toThrow('Failed to delete resource rows')
  })
})

describe('getCommunityAdminEmails', () => {
  it('returns the configured admin_emails list for the given slug', async () => {
    mockFrom.mockReturnValue(
      chainable({ data: { admin_emails: ['jane@example.com', 'sam@example.com'] }, error: null }),
    )
    expect(await getCommunityAdminEmails('philly')).toEqual(['jane@example.com', 'sam@example.com'])
  })

  it('returns an empty array when the community has no admin_emails set', async () => {
    mockFrom.mockReturnValue(chainable({ data: { admin_emails: [] }, error: null }))
    expect(await getCommunityAdminEmails('philly')).toEqual([])
  })

  it('returns an empty array when the community does not exist', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: null }))
    expect(await getCommunityAdminEmails('nonexistent')).toEqual([])
  })
})

describe('getCommunityNotifyRecipients', () => {
  it('returns admin_emails', async () => {
    mockFrom.mockReturnValue(chainable({ data: { admin_emails: ['jane@example.com'] }, error: null }))
    expect(await getCommunityNotifyRecipients('philly')).toEqual(['jane@example.com'])
  })

  it('returns an empty array when admin_emails is empty', async () => {
    mockFrom.mockReturnValue(chainable({ data: { admin_emails: [] }, error: null }))
    expect(await getCommunityNotifyRecipients('philly')).toEqual([])
  })

  it('excludes any admin on notify_muted_emails, case-insensitively', async () => {
    mockFrom.mockReturnValue(
      chainable({
        data: {
          admin_emails: ['jane@example.com', 'sam@example.com'],
          notify_muted_emails: ['JANE@EXAMPLE.COM'],
        },
        error: null,
      }),
    )
    expect(await getCommunityNotifyRecipients('philly')).toEqual(['sam@example.com'])
  })

  it('a muted list that covers everyone returns [] (email.ts then emails every admin)', async () => {
    mockFrom.mockReturnValue(
      chainable({
        data: {
          admin_emails: ['jane@example.com'],
          notify_muted_emails: ['jane@example.com'],
        },
        error: null,
      }),
    )
    expect(await getCommunityNotifyRecipients('philly')).toEqual([])
  })
})

describe('getAdminNotifyPreference', () => {
  it('is true when the admin is not on notify_muted_emails', async () => {
    mockFrom.mockReturnValue(chainable({ data: { notify_muted_emails: [] }, error: null }))
    expect(await getAdminNotifyPreference('philly', 'jane@example.com')).toBe(true)
  })

  it('is false when the admin is on notify_muted_emails, case-insensitively', async () => {
    mockFrom.mockReturnValue(chainable({ data: { notify_muted_emails: ['JANE@example.com'] }, error: null }))
    expect(await getAdminNotifyPreference('philly', 'jane@example.com')).toBe(false)
  })

  it('is true when the community row has no notify_muted_emails set', async () => {
    mockFrom.mockReturnValue(chainable({ data: { notify_muted_emails: null }, error: null }))
    expect(await getAdminNotifyPreference('philly', 'jane@example.com')).toBe(true)
  })
})

describe('setAdminNotifyPreference', () => {
  it('adds the email to notify_muted_emails when muting', async () => {
    const readBuilder = chainable({ data: { notify_muted_emails: [] }, error: null })
    const updateBuilder = chainable({ data: null, error: null })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    await setAdminNotifyPreference('philly', 'jane@example.com', false)

    expect(updateBuilder.update).toHaveBeenCalledWith({ notify_muted_emails: ['jane@example.com'] })
    expect(updateBuilder.eq).toHaveBeenCalledWith('slug', 'philly')
  })

  it('removes the email from notify_muted_emails when unmuting, case-insensitively', async () => {
    const readBuilder = chainable({ data: { notify_muted_emails: ['JANE@example.com', 'sam@example.com'] }, error: null })
    const updateBuilder = chainable({ data: null, error: null })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    await setAdminNotifyPreference('philly', 'jane@example.com', true)

    expect(updateBuilder.update).toHaveBeenCalledWith({ notify_muted_emails: ['sam@example.com'] })
  })

  it('is a no-op write that still succeeds when muting an already-muted email', async () => {
    const readBuilder = chainable({ data: { notify_muted_emails: ['jane@example.com'] }, error: null })
    const updateBuilder = chainable({ data: null, error: null })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    await setAdminNotifyPreference('philly', 'jane@example.com', false)

    expect(updateBuilder.update).toHaveBeenCalledWith({ notify_muted_emails: ['jane@example.com'] })
  })

  it('throws with the Supabase error message on failure', async () => {
    const readBuilder = chainable({ data: { notify_muted_emails: [] }, error: null })
    const updateBuilder = chainable({ data: null, error: { message: 'boom' } })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    await expect(setAdminNotifyPreference('philly', 'jane@example.com', false)).rejects.toThrow(
      'Failed to update notification preference: boom',
    )
  })
})

describe('getReviewActionRecipients', () => {
  it('returns every opted-in admin except the acting one, case-insensitively', async () => {
    mockFrom.mockReturnValue(
      chainable({ data: { notify_review_emails: ['jane@example.com', 'SAM@example.com'] }, error: null }),
    )
    expect(await getReviewActionRecipients('philly', 'jane@example.com')).toEqual(['SAM@example.com'])
  })

  it('returns an empty array when nobody has opted in', async () => {
    mockFrom.mockReturnValue(chainable({ data: { notify_review_emails: [] }, error: null }))
    expect(await getReviewActionRecipients('philly', 'jane@example.com')).toEqual([])
  })

  it('returns an empty array when the community row has no notify_review_emails set', async () => {
    mockFrom.mockReturnValue(chainable({ data: { notify_review_emails: null }, error: null }))
    expect(await getReviewActionRecipients('philly', 'jane@example.com')).toEqual([])
  })
})

describe('getAdminReviewNotifyPreference', () => {
  it('is false (opt-in default) when the admin has never turned it on', async () => {
    mockFrom.mockReturnValue(chainable({ data: { notify_review_emails: [] }, error: null }))
    expect(await getAdminReviewNotifyPreference('philly', 'jane@example.com')).toBe(false)
  })

  it('is true when the admin is on notify_review_emails, case-insensitively', async () => {
    mockFrom.mockReturnValue(chainable({ data: { notify_review_emails: ['JANE@example.com'] }, error: null }))
    expect(await getAdminReviewNotifyPreference('philly', 'jane@example.com')).toBe(true)
  })
})

describe('setAdminReviewNotifyPreference', () => {
  it('adds the email to notify_review_emails when opting in', async () => {
    const readBuilder = chainable({ data: { notify_review_emails: [] }, error: null })
    const updateBuilder = chainable({ data: null, error: null })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    await setAdminReviewNotifyPreference('philly', 'jane@example.com', true)

    expect(updateBuilder.update).toHaveBeenCalledWith({ notify_review_emails: ['jane@example.com'] })
    expect(updateBuilder.eq).toHaveBeenCalledWith('slug', 'philly')
  })

  it('removes the email from notify_review_emails when opting out, case-insensitively', async () => {
    const readBuilder = chainable({ data: { notify_review_emails: ['JANE@example.com', 'sam@example.com'] }, error: null })
    const updateBuilder = chainable({ data: null, error: null })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    await setAdminReviewNotifyPreference('philly', 'jane@example.com', false)

    expect(updateBuilder.update).toHaveBeenCalledWith({ notify_review_emails: ['sam@example.com'] })
  })

  it('throws with the Supabase error message on failure', async () => {
    const readBuilder = chainable({ data: { notify_review_emails: [] }, error: null })
    const updateBuilder = chainable({ data: null, error: { message: 'boom' } })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    await expect(setAdminReviewNotifyPreference('philly', 'jane@example.com', true)).rejects.toThrow(
      'Failed to update notification preference: boom',
    )
  })
})

describe('listCommunityAdminEmails', () => {
  it('keys admin_emails by slug for every community', async () => {
    mockFrom.mockReturnValue(
      chainable({
        data: [
          { slug: 'philly', admin_emails: ['phillyjewishguide@gmail.com'] },
          { slug: 'ues', admin_emails: [] },
        ],
        error: null,
      }),
    )
    expect(await listCommunityAdminEmails()).toEqual({
      philly: ['phillyjewishguide@gmail.com'],
      ues: [],
    })
  })

  it('returns an empty object when the table read fails', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    expect(await listCommunityAdminEmails()).toEqual({})
  })
})

describe('setCommunityEmailLists', () => {
  it('updates admin_emails', async () => {
    const updateBuilder = chainable({ data: { ...philly }, error: null })
    mockFrom.mockReturnValue(updateBuilder)

    await setCommunityEmailLists('philly', { adminEmails: ['jane@example.com'] })

    expect(updateBuilder.update).toHaveBeenCalledWith({ admin_emails: ['jane@example.com'] })
    expect(updateBuilder.eq).toHaveBeenCalledWith('slug', 'philly')
  })

  it('throws with the Supabase error message on failure', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    await expect(setCommunityEmailLists('philly', { adminEmails: ['jane@example.com'] })).rejects.toThrow(
      'Failed to update "philly"\'s email lists: boom',
    )
  })

  // Nov 29 (the user): a community always has an admin, so there's always
  // someone a new submission is emailed to.
  it('never empties the list', async () => {
    const updateBuilder = chainable({ data: { ...philly }, error: null })
    mockFrom.mockReturnValue(updateBuilder)
    await expect(setCommunityEmailLists('philly', { adminEmails: [] })).rejects.toThrow('A community needs at least one admin.')
    await expect(setCommunityEmailLists('philly', { adminEmails: ['  '] })).rejects.toThrow('A community needs at least one admin.')
    expect(updateBuilder.update).not.toHaveBeenCalled()
  })
})

describe('removeCommunityAdminEmail', () => {
  it('takes one off, and their notification choices with it', async () => {
    const readBuilder = chainable({ data: { admin_emails: ['jane@example.com', 'sam@example.com'], notify_muted_emails: ['sam@example.com'], notify_review_emails: [] }, error: null })
    const updateBuilder = chainable({ data: null, error: null })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)
    expect(await removeCommunityAdminEmail('philly', 'SAM@example.com')).toEqual(['jane@example.com'])
    expect(updateBuilder.update).toHaveBeenCalledWith({ admin_emails: ['jane@example.com'], notify_muted_emails: [], notify_review_emails: [] })
  })

  it('never takes off the last one', async () => {
    const readBuilder = chainable({ data: { admin_emails: ['jane@example.com'], notify_muted_emails: [], notify_review_emails: [] }, error: null })
    mockFrom.mockReturnValueOnce(readBuilder)
    await expect(removeCommunityAdminEmail('philly', 'jane@example.com')).rejects.toThrow('A community needs at least one admin.')
    expect(mockFrom).toHaveBeenCalledTimes(1)
  })
})

describe('addCommunityAdminEmail', () => {
  it('appends the email when it is not already on the list', async () => {
    const readBuilder = chainable({ data: { admin_emails: ['jane@example.com'] }, error: null })
    const updateBuilder = chainable({ data: null, error: null })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    const result = await addCommunityAdminEmail('philly', 'sam@example.com')

    expect(result).toEqual(['jane@example.com', 'sam@example.com'])
    expect(updateBuilder.update).toHaveBeenCalledWith({ admin_emails: ['jane@example.com', 'sam@example.com'] })
  })

  it('is a case-insensitive no-op when the email is already on the list', async () => {
    const readBuilder = chainable({ data: { admin_emails: ['jane@example.com'] }, error: null })
    mockFrom.mockReturnValueOnce(readBuilder)

    const result = await addCommunityAdminEmail('philly', 'JANE@EXAMPLE.COM')

    expect(result).toEqual(['jane@example.com'])
    // Only the read happened — no update call.
    expect(mockFrom).toHaveBeenCalledTimes(1)
  })

  it('rejects a blank email', async () => {
    await expect(addCommunityAdminEmail('philly', '   ')).rejects.toThrow('Email is required.')
  })

  it('throws with the Supabase error message on failure', async () => {
    const readBuilder = chainable({ data: { admin_emails: [] }, error: null })
    const updateBuilder = chainable({ data: null, error: { message: 'boom' } })
    mockFrom.mockReturnValueOnce(readBuilder).mockReturnValueOnce(updateBuilder)

    await expect(addCommunityAdminEmail('philly', 'sam@example.com')).rejects.toThrow(
      'Failed to add "sam@example.com": boom',
    )
  })
})

describe('setCommunityVisibility', () => {
  it('publishing sets visible=true and leaves the token alone', async () => {
    const updateBuilder = chainable({
      data: { ...baltimore, visible: true, preview_token: 'unchanged-token' },
      error: null,
    })
    mockFrom.mockReturnValue(updateBuilder)

    const { community, previewToken } = await setCommunityVisibility('baltimore', true)

    expect(updateBuilder.update).toHaveBeenCalledWith({ visible: true })
    expect(updateBuilder.eq).toHaveBeenCalledWith('slug', 'baltimore')
    expect(community.visible).toBe(true)
    expect(previewToken).toBe('unchanged-token')
  })

  it('unpublishing rotates the preview token', async () => {
    const updateBuilder = chainable({
      data: { ...baltimore, visible: false, preview_token: 'freshly-rotated-token' },
      error: null,
    })
    mockFrom.mockReturnValue(updateBuilder)

    const { community, previewToken } = await setCommunityVisibility('baltimore', false)

    expect(updateBuilder.update).toHaveBeenCalledWith({ visible: false, preview_token: expect.any(String) })
    expect(community.visible).toBe(false)
    expect(previewToken).toBe('freshly-rotated-token')
  })

  it('throws with the Supabase error message on failure', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    await expect(setCommunityVisibility('baltimore', false)).rejects.toThrow(
      'Failed to update "baltimore"\'s visibility: boom',
    )
  })
})

describe('listCommunityVisibility', () => {
  it('keys visible + previewToken by slug for every community', async () => {
    mockFrom.mockReturnValue(
      chainable({
        data: [
          { slug: 'philly', visible: true, preview_token: 'philly-token' },
          { slug: 'blatimore', visible: false, preview_token: 'blatimore-token' },
        ],
        error: null,
      }),
    )
    expect(await listCommunityVisibility()).toEqual({
      philly: { visible: true, previewToken: 'philly-token' },
      blatimore: { visible: false, previewToken: 'blatimore-token' },
    })
  })

  it('returns an empty object when the table read fails', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: { message: 'boom' } }))
    expect(await listCommunityVisibility()).toEqual({})
  })
})

describe('listCommunityPreviewTokens', () => {
  it('keys preview_token by slug for every community', async () => {
    mockFrom.mockReturnValue(
      chainable({
        data: [
          { slug: 'philly', preview_token: 'philly-token' },
          { slug: 'blatimore', preview_token: 'blatimore-token' },
        ],
        error: null,
      }),
    )
    expect(await listCommunityPreviewTokens()).toEqual({
      philly: 'philly-token',
      blatimore: 'blatimore-token',
    })
  })
})

describe('getCommunityPreviewToken', () => {
  it('returns the token for the given slug', async () => {
    mockFrom.mockReturnValue(chainable({ data: { preview_token: 'philly-token' }, error: null }))
    expect(await getCommunityPreviewToken('philly')).toBe('philly-token')
  })

  it('returns null when the community does not exist', async () => {
    mockFrom.mockReturnValue(chainable({ data: null, error: null }))
    expect(await getCommunityPreviewToken('nonexistent')).toBeNull()
  })
})

describe('communitySlugFromRequest', () => {
  it('reads the community query param', () => {
    const request = new Request('https://example.com/api/categories?community=baltimore')
    expect(communitySlugFromRequest(request)).toBe('baltimore')
  })

  it('returns null when the param is absent', () => {
    const request = new Request('https://example.com/api/categories')
    expect(communitySlugFromRequest(request)).toBeNull()
  })
})

// Settings › Default location (Nov 19): an admin moves where a visitor is
// taken to be; the time zone follows the place, the name and region stay.
describe('the default location', () => {
  it('saves the place with its name, and the time zone it is in', async () => {
    const builder = chainable({ data: [{ slug: 'pgh' }], error: null })
    mockFrom.mockReturnValue(builder)
    const saved = await setCommunityDefaultLocation('pgh', { lat: 40.4383, lng: -79.9227, label: ' Squirrel Hill, Pittsburgh, PA ' })
    expect(builder.update).toHaveBeenCalledWith({ map_center: { lat: 40.4383, lng: -79.9227, label: 'Squirrel Hill, Pittsburgh, PA' }, timezone: 'America/New_York' })
    expect(builder.eq).toHaveBeenCalledWith('slug', 'pgh')
    expect(saved.timezone).toBe('America/New_York')
  })

  it('takes the time zone from where the place is, not the old one', async () => {
    const builder = chainable({ data: [{ slug: 'la' }], error: null })
    mockFrom.mockReturnValue(builder)
    expect((await setCommunityDefaultLocation('la', { lat: 34.07, lng: -118.35, label: 'Pico-Robertson' })).timezone).toBe('America/Los_Angeles')
  })

  it.each([
    ['a latitude off the map', { lat: 91, lng: 0, label: 'x' }],
    ['no coordinates at all', { lat: NaN, lng: 0, label: 'x' }],
    ['no name', { lat: 40, lng: -75, label: '  ' }],
  ])('refuses %s, writing nothing', async (_n, place) => {
    mockFrom.mockReturnValue(chainable({ data: [], error: null }))
    await expect(setCommunityDefaultLocation('pgh', place)).rejects.toBeInstanceOf(RangeError)
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('says so when there is no such community', async () => {
    mockFrom.mockReturnValue(chainable({ data: [], error: null }))
    await expect(setCommunityDefaultLocation('nope', { lat: 40, lng: -75, label: 'x' })).rejects.toThrow('No community')
  })

  it('reads back the picked name, and the point without it', async () => {
    mockFrom.mockReturnValue(chainable({ data: { map_center: { lat: 40.44, lng: -79.92, label: 'Squirrel Hill' }, region: 'Pittsburgh', timezone: 'America/New_York' }, error: null }))
    expect(await getCommunityDefaultLocation('pgh')).toEqual({ center: { lat: 40.44, lng: -79.92 }, label: 'Squirrel Hill', region: 'Pittsburgh', timezone: 'America/New_York' })
  })

  it('has no name until an admin picks one (the city it was made with)', async () => {
    mockFrom.mockReturnValue(chainable({ data: { map_center: { lat: 40.44, lng: -79.99 }, region: 'Pittsburgh', timezone: 'America/New_York' }, error: null }))
    expect((await getCommunityDefaultLocation('pgh'))?.label).toBeNull()
  })

  it("keeps the name out of the community's centre, and on its own", async () => {
    mockFrom.mockReturnValue(chainable({ data: [{ ...philly, map_center: { lat: 39.95, lng: -75.16, label: 'Center City' } }], error: null }))
    const [c] = await listCommunities()
    expect(c.mapCenter).toEqual({ lat: 39.95, lng: -75.16 })
    expect(c.mapCenterLabel).toBe('Center City')
  })
})

describe('deleteCommunity — in one step, once 109 has run (Nov 21)', () => {
  it('hands every table to delete_community, in order, and deletes nothing itself', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly, baltimore], error: null }))
    mockRpc.mockResolvedValue({ error: null })
    await deleteCommunity('baltimore')
    expect(mockRpc).toHaveBeenCalledWith('delete_community', { p_slug: 'baltimore', p_tables: [...COMMUNITY_SCOPED_TABLES] })
    // Only listCommunities() read a table.
    expect(mockFrom).toHaveBeenCalledTimes(1)
  })

  it('a failure there throws, with no table touched', async () => {
    mockFrom.mockReturnValue(chainable({ data: [philly, baltimore], error: null }))
    mockRpc.mockResolvedValue({ error: { message: 'boom' } })
    await expect(deleteCommunity('baltimore')).rejects.toThrow('Failed to delete community: boom')
    expect(mockFrom).toHaveBeenCalledTimes(1)
  })
})

describe('removeUnfinishedCommunity (Nov 21, the save survey)', () => {
  it('deletes one the cached list doesn’t have yet, without reading the list', async () => {
    mockRpc.mockResolvedValue({ error: null })
    await removeUnfinishedCommunity('ues')
    expect(mockRpc).toHaveBeenCalledWith('delete_community', { p_slug: 'ues', p_tables: [...COMMUNITY_SCOPED_TABLES] })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('without 109, never deletes the default community’s row', async () => {
    const builders: ReturnType<typeof chainable>[] = []
    mockFrom.mockImplementation(() => {
      const b = chainable({ error: null })
      builders.push(b)
      return b
    })
    await removeUnfinishedCommunity('ues')
    expect(builders.at(-1)!.eq).toHaveBeenCalledWith('is_default', false)
  })
})
