import { beforeEach, describe, expect, it, vi } from 'vitest'

// The listings and pages as the store reads them, and what it writes:
// each patch_resource_details call (patchListing) and each plain update or
// insert, recorded so a test sees what was asked for.
const db = vi.hoisted(() => ({
  category: [] as Record<string, unknown>[],
  resource: [] as Record<string, unknown>[],
  patches: [] as { p_id: string; p_set: Record<string, unknown>; p_unset: string[]; p_columns: unknown }[],
  updates: [] as Record<string, unknown>[],
  inserts: [] as Record<string, unknown>[],
}))
vi.mock('./supabase/admin', () => ({
  getAdminClient: () => ({
    rpc: async (_name: string, args: (typeof db.patches)[number]) => {
      db.patches.push(args)
      return { data: true, error: null }
    },
    from: (table: 'category' | 'resource') => {
      let rows = [...db[table]]
      const builder: Record<string, unknown> = {}
      Object.assign(builder, {
        select: () => builder,
        eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), builder),
        in: (k: string, vs: unknown[]) => ((rows = rows.filter((r) => vs.includes(r[k]))), builder),
        order: () => builder,
        range: () => builder,
        update: (patch: Record<string, unknown>) => (db.updates.push(patch), builder),
        insert: async (row: Record<string, unknown>) => (db.inserts.push(row), { error: null }),
        then: (resolve: (v: unknown) => void) => resolve({ data: rows, error: null }),
      })
      return builder
    },
  }),
}))

import { eruvMapsVersion, listEmailedEruvim, listEruvMapSources, listEruvim, listEruvimForAdmin, saveEmailRead, saveLineRead, saveStatusRead, updateEruv } from './eruvStore'

const page = {
  community_id: 'philly',
  id: 'eruv-information',
  kind: 'listing',
  fields: [
    { key: 'eruvStatus', label: 'Status', type: 'eruvStatus' },
    { key: 'covers', label: 'Where it goes', type: 'textarea' },
    { key: 'website', label: 'Website', type: 'url' },
    { key: 'hotline', label: 'Hotline', type: 'tel' },
    { key: 'mikvah', label: 'Mikvah nearby', type: 'text' },
    { key: 'eruvMap', label: 'Map', type: 'mapLine' },
  ],
}
const file = { lines: [{ name: 'A', points: [[0, 0]] }] }
const centerCity = () => ({
  id: 'cc-uuid',
  community_id: 'philly',
  category: 'eruv-information',
  name: 'Center City Eruv',
  status: 'approved',
  reviewed_at: '2026-11-01T00:00:00Z',
  details: {
    covers: 'Center City',
    website: 'https://cc.example',
    mikvah: 'Yes',
    eruvStatus: { page: 'https://cc.example/status', dated: true },
    eruvMap: { url: 'https://cc.example/map.kml', leaveOut: ['Old'] },
    legacyId: 'center-city',
    confirmedAt: '2026-11-02',
    eruvRead: { eruvStatus: { status: 'up', words: 'It is up.', checkedAt: '2026-11-28T20:00:00Z' } },
    lineRead: { eruvMap: { file, readAt: '2026-11-28T04:00:00Z' } },
  },
})
const northeast = () => ({
  id: 'ne-uuid',
  community_id: 'philly',
  category: 'eruv-information',
  name: 'Northeast Eruv',
  status: 'approved',
  details: { eruvStatus: { email: 'ne@groups.example' }, eruvRead: { eruvStatus: { emailKept: { messageId: 'm1' } } } },
})

beforeEach(() => {
  db.category = [page, { community_id: 'philly', id: 'shuls', kind: 'listing', fields: [{ key: 'hours', label: 'Hours', type: 'hours' }] }]
  db.resource = [centerCity(), northeast(), { id: 'shul', community_id: 'philly', category: 'shuls', name: 'A shul', status: 'approved', details: {} }]
  db.patches = []
  db.updates = []
  db.inserts = []
})

describe('eruvs are the listings of a page with a status or map field', () => {
  it('as the screens have always read them', async () => {
    const { eruvim, available } = await listEruvim('philly')
    expect(available).toBe(true)
    expect(eruvim.map((e) => e.name)).toEqual(['Center City Eruv', 'Northeast Eruv'])
    expect(eruvim[0]).toMatchObject({
      id: 'cc-uuid',
      legacyId: 'center-city',
      hotline: null,
      statusUrl: 'https://cc.example/status',
      statusDated: true,
      status: 'up',
      statusWords: 'It is up.',
      statusCheckedAt: '2026-11-28T20:00:00Z',
      statusEmailed: false,
    })
  })

  it('its own details are the page’s own fields only, never the site’s keys', async () => {
    const cc = (await listEruvimForAdmin('philly')).eruvim[0]
    expect(cc.details).toEqual({ covers: 'Center City', mikvah: 'Yes' })
    expect(cc.website).toBe('https://cc.example')
  })

  // Tracker 110 (Nov 30): /api/eruv serves the status, not a copy of the
  // listing. A visitor's screen takes the listing's own fields from the
  // listing, as on any page.
  it('gives visitors the status, its name and phone, and none of the listing’s other fields', async () => {
    const [cc] = (await listEruvim('philly')).eruvim
    for (const k of ['website', 'alertsUrl', 'covers', 'details']) expect(cc).not.toHaveProperty(k)
    expect(JSON.stringify(cc)).not.toContain('cc.example/map')
    expect(JSON.stringify(cc)).not.toContain('Mikvah')
  })

  // Tracker 110: the phone, website and alerts link are the page's fields
  // of those kinds, whatever an admin keyed or named them.
  it('reads the phone, website and alerts link from its page’s fields of those kinds', async () => {
    db.category = [{
      ...page,
      fields: [
        { key: 'eruvStatus', label: 'Status', type: 'eruvStatus' },
        { key: 'alerts', label: 'Email alerts', type: 'url' },
        { key: 'site', label: 'Website', type: 'url' },
        { key: 'line', label: 'Call for the status', type: 'tel' },
      ],
    }]
    db.resource = [{ ...centerCity(), details: { ...centerCity().details, website: undefined, site: 'https://cc.example', line: '215-555-0199', alerts: 'https://cc.example/alerts' } }]
    expect((await listEruvim('philly')).eruvim[0].hotline).toBe('215-555-0199')
    expect((await listEruvimForAdmin('philly')).eruvim[0]).toMatchObject({ website: 'https://cc.example', hotline: '215-555-0199', alertsUrl: 'https://cc.example/alerts' })
  })

  it('says one is emailed, never the address, to visitors', async () => {
    const ne = (await listEruvim('philly')).eruvim[1]
    expect(ne.statusEmailed).toBe(true)
    expect(JSON.stringify(ne)).not.toContain('ne@groups.example')
    expect((await listEmailedEruvim('philly')).map((e) => [e.name, e.statusEmail, e.statusEmailKept])).toEqual([['Northeast Eruv', 'ne@groups.example', { messageId: 'm1' }]])
  })

  it('gives the admin the map as last read, and what is left off', async () => {
    const [cc] = (await listEruvimForAdmin('philly')).eruvim
    expect(cc).toMatchObject({ lineUrl: 'https://cc.example/map.kml', rawLine: file, lineLeaveOut: ['Old'], lineHidePoints: false, active: true, updatedAt: '2026-11-28T20:00:00Z' })
    expect((await listEruvMapSources('philly')).map((s) => s.id)).toEqual(['cc-uuid'])
  })

  // Board G3 (Nov 30).
  it('a map’s approved notes, and when the map last changed, go with it', async () => {
    const note = { at: [39.95, -75.17], text: 'Wire down at 25th', on: '2026-11-30T10:00:00Z' }
    const cc = db.resource[0] as { details: Record<string, unknown> }
    cc.details.eruvMap = { url: 'https://cc.example/map.kml', notes: [note] }
    cc.details.lineRead = { eruvMap: { file, readAt: 't', since: '2026-11-29T03:00:00Z' } }
    const [source] = await listEruvMapSources('philly')
    expect(source.lineNotes).toEqual([note])
    expect(source.lineSince).toBe('2026-11-29T03:00:00Z')
  })

  it('an unchanged map keeps when it last changed', async () => {
    const cc = db.resource[0] as { details: Record<string, unknown> }
    cc.details.lineRead = { eruvMap: { file, readAt: 't', since: 's' } }
    await saveLineRead('philly', 'cc-uuid', { ok: true, file: null, at: 't2' })
    expect(db.patches[0].p_set.lineRead).toEqual({ eruvMap: { file, readAt: 't2', error: null, since: 's' } })
  })

  // Board G2 (Nov 30).
  it('a visitor’s approved Up or Down stands until the eruv posts something new', async () => {
    const said = { status: 'down', at: '2026-11-28T21:00:00Z' }
    const read = { status: 'up', words: 'It is up.', checkedAt: '2026-11-28T21:15:00Z', since: '2026-11-28T20:00:00Z' }
    const cc = db.resource[0] as { details: Record<string, unknown> }
    cc.details.eruvStatus = { page: 'https://cc.example/status', dated: true, said }
    cc.details.eruvRead = { eruvStatus: read }
    expect((await listEruvim('philly')).eruvim[0].statusSaid).toEqual(said)
    read.since = '2026-11-28T21:30:00Z'
    expect((await listEruvim('philly')).eruvim[0].statusSaid).toBeUndefined()
  })

  it('a hidden one is the admin’s only', async () => {
    db.resource[0].status = 'archived'
    expect((await listEruvim('philly')).eruvim.map((e) => e.name)).toEqual(['Northeast Eruv'])
    expect((await listEruvimForAdmin('philly')).eruvim.find((e) => e.name === 'Center City Eruv')?.active).toBe(false)
  })

  // A page is read by its fields alone: a new Eruv page is made with its
  // Status and Map saved (ERUV_PAGE_START), and a page without either, of
  // any kind, holds no eruvs. Until Nov 30 an Eruv page with no fields
  // saved was given them on every read.
  it('an Eruv page with neither field holds none, as any page', async () => {
    db.category = [{ ...page, fields: [] }]
    expect(await listEruvim('philly')).toEqual({ eruvim: [], available: false })
  })

  // Board F8 (Nov 30): Status and Map are fields any page can have, and
  // only the listings they're filled in for are eruvs, on any page: the
  // Eruv page's own too (tracker 110, no page is read differently).
  it('a page of places with a Status field: only the listings with one are eruvs', async () => {
    db.category = [
      { ...page, has_address: false },
      { community_id: 'philly', id: 'shuls', kind: 'listing', has_address: true, fields: [{ key: 'st', label: 'Status', type: 'eruvStatus' }] },
    ]
    db.resource = [
      centerCity(),
      { id: 'elkins', community_id: 'philly', category: 'eruv-information', name: 'Elkins Park Eruv', status: 'approved', details: {} },
      { id: 'shul-a', community_id: 'philly', category: 'shuls', name: 'A shul', status: 'approved', details: { st: { page: 'https://a.example/eruv' } } },
      { id: 'shul-b', community_id: 'philly', category: 'shuls', name: 'B shul', status: 'approved', details: { st: {} } },
      { id: 'shul-c', community_id: 'philly', category: 'shuls', name: 'C shul', status: 'approved', details: {} },
    ]
    expect((await listEruvim('philly')).eruvim.map((e) => e.name)).toEqual(['A shul', 'Center City Eruv'])
    expect((await listEruvimForAdmin('philly')).eruvim.map((e) => e.name)).toEqual(['A shul', 'Center City Eruv'])
  })

  it('a community with no such page has none, and says so', async () => {
    db.category = db.category.filter((c) => c.id !== 'eruv-information')
    expect(await listEruvim('philly')).toEqual({ eruvim: [], available: false })
  })
})

describe('the watches write what they read in the site’s own keys', () => {
  it('a status read, under the page’s status field', async () => {
    await saveStatusRead('philly', 'cc-uuid', { ok: true, status: 'down', words: 'Down.', postedOn: '2026-11-29', at: '2026-11-29T18:00:00Z' })
    expect(db.patches).toHaveLength(1)
    expect(db.patches[0].p_id).toBe('cc-uuid')
    expect(Object.keys(db.patches[0].p_set)).toEqual(['eruvRead'])
    expect(db.patches[0].p_set.eruvRead).toEqual({ eruvStatus: { status: 'down', words: 'Down.', postedOn: '2026-11-29', checkedAt: '2026-11-29T18:00:00Z', error: null, since: '2026-11-29T18:00:00Z' } })
  })

  // Board G2 (Nov 30): a visitor's approved word stands until the eruv
  // posts something new, so a read records when its post last changed.
  it('the same post read again keeps when it was first read; a new one starts afresh', async () => {
    ;(db.resource[0] as { details: Record<string, unknown> }).details.eruvRead = { eruvStatus: { status: 'up', words: 'It is up.', postedOn: null, checkedAt: '2026-11-28T20:00:00Z', since: '2026-11-27T10:00:00Z' } }
    await saveStatusRead('philly', 'cc-uuid', { ok: true, status: 'up', words: 'It is up.', postedOn: null, at: '2026-11-29T18:00:00Z' })
    const since = (i: number) => (db.patches[i].p_set.eruvRead as { eruvStatus: { since?: string } }).eruvStatus.since
    expect(since(0)).toBe('2026-11-27T10:00:00Z')
    await saveStatusRead('philly', 'cc-uuid', { ok: true, status: 'up', words: 'Up again.', postedOn: null, at: '2026-11-29T18:15:00Z' })
    expect(since(1)).toBe('2026-11-29T18:15:00Z')
  })

  // Board H6 (Dec 1): no admin ticks "dated". A page counts as posting
  // each week once its post's date is seen to move to a later week, and
  // stays so when a later week's post has none ("Not posted yet this
  // week"). A date alone isn't enough: Center City dates a post it keeps
  // "as needed", and read as "Not posted yet this week" while it was up.
  it('a page counts as weekly once its date moves to a later week, and stays', async () => {
    const page = { ...db.resource[0], details: { ...(db.resource[0] as { details: Record<string, unknown> }).details, eruvStatus: { page: 'https://cc.example/status' } } }
    db.resource[0] = page as (typeof db.resource)[0]
    const dated = async () => (await listEruvim('philly')).eruvim[0].statusDated
    const read = async (postedOn: string | null, at: string) => {
      await saveStatusRead('philly', 'cc-uuid', { ok: true, status: 'up', words: `Up ${postedOn}`, postedOn, at })
      ;(page.details as Record<string, unknown>).eruvRead = db.patches.at(-1)!.p_set.eruvRead
    }
    ;(page.details as Record<string, unknown>).eruvRead = { eruvStatus: { status: 'up', postedOn: null, checkedAt: 't0' } }
    await read('2026-11-28', 't1')
    expect(await dated()).toBe(false)
    await read('2026-11-28', 't2')
    expect(await dated()).toBe(false)
    await read('2026-12-04', 't3')
    expect(await dated()).toBe(true)
    await read(null, 't4')
    expect(await dated()).toBe(true)
  })

  it('a date that never moves is not weekly, and H6’s old mark is not read', async () => {
    const page = { ...db.resource[0], details: { ...(db.resource[0] as { details: Record<string, unknown> }).details, eruvStatus: { page: 'https://cc.example/status' } } }
    db.resource[0] = page as (typeof db.resource)[0]
    ;(page.details as Record<string, unknown>).eruvRead = { eruvStatus: { status: 'up', postedOn: '2026-08-28', dated: true, checkedAt: 't0' } }
    expect((await listEruvim('philly')).eruvim[0].statusDated).toBe(false)
    await saveStatusRead('philly', 'cc-uuid', { ok: true, status: 'up', words: 'Up.', postedOn: '2026-08-28', at: 't1' })
    expect((db.patches[0].p_set.eruvRead as { eruvStatus: { weekly?: boolean } }).eruvStatus.weekly).toBeUndefined()
  })

  it('a failed read keeps the last status', async () => {
    await saveStatusRead('philly', 'cc-uuid', { ok: false, error: 'timeout', at: '2026-11-29T18:00:00Z' })
    expect(db.patches[0].p_set.eruvRead).toEqual({ eruvStatus: { status: 'up', words: 'It is up.', checkedAt: '2026-11-28T20:00:00Z', errorAt: '2026-11-29T18:00:00Z', error: 'timeout' } })
  })

  it('by the id it had in the table too', async () => {
    await saveStatusRead('philly', 'center-city', { ok: false, error: 'x', at: 't' })
    expect(db.patches[0].p_id).toBe('cc-uuid')
  })

  it('an email’s read, and what was kept of it', async () => {
    await saveEmailRead('philly', 'ne-uuid', { ok: true, status: 'up', words: null, postedOn: null, at: 't' }, null)
    expect(db.patches[0].p_set.eruvRead).toEqual({ eruvStatus: { status: 'up', words: null, postedOn: null, checkedAt: 't', error: null, since: 't', emailKept: null } })
  })

  it('a new copy of the map, and a failed read keeps the old one', async () => {
    const next = { lines: [] }
    await saveLineRead('philly', 'cc-uuid', { ok: true, file: next, at: 't' })
    expect(db.patches[0].p_set.lineRead).toEqual({ eruvMap: { file: next, readAt: 't', error: null, since: 't' } })
    await saveLineRead('philly', 'cc-uuid', { ok: false, error: 'gone', at: 't2' })
    expect(db.patches[1].p_set.lineRead).toEqual({ eruvMap: { file, readAt: 't2', error: 'gone' } })
  })
})

describe('an admin’s edit', () => {
  it('sets the fields, and a new status page starts afresh', async () => {
    await updateEruv('philly', 'cc-uuid', { name: 'Center City', statusUrl: 'https://new.example/status', hotline: '215-555-0100' }, { statusUrl: 'https://cc.example/status', lineUrl: 'https://cc.example/map.kml' })
    const { p_set, p_columns } = db.patches[0]
    expect(p_columns).toEqual({ name: 'Center City' })
    // The old page's Dated went with it: the new one's is worked out from its post.
    expect(p_set.eruvStatus).toEqual({ page: 'https://new.example/status' })
    expect(p_set.hotline).toBe('215-555-0100')
    expect(p_set.eruvRead).toEqual({ eruvStatus: {} })
    expect(p_set).not.toHaveProperty('lineRead')
  })

  it('leaving out a part of the map keeps the copy of it', async () => {
    await updateEruv('philly', 'cc-uuid', { lineUrl: 'https://cc.example/map.kml', lineLeaveOut: ['Old', 'Older'] }, { statusUrl: 'https://cc.example/status', lineUrl: 'https://cc.example/map.kml' })
    expect(db.patches[0].p_set).toEqual({ eruvMap: { url: 'https://cc.example/map.kml', leaveOut: ['Old', 'Older'] } })
  })

  it('emails in place of the page', async () => {
    await updateEruv('philly', 'cc-uuid', { statusUrl: null, statusEmail: 'cc@groups.example' }, { statusUrl: 'https://cc.example/status', lineUrl: null })
    expect(db.patches[0].p_set.eruvStatus).toEqual({ email: 'cc@groups.example' })
  })

  it('its page’s own fields, all of them, and never the site’s keys', async () => {
    await updateEruv('philly', 'cc-uuid', { details: { parking: 'Street' } }, { statusUrl: 'https://cc.example/status', lineUrl: 'https://cc.example/map.kml' })
    expect(db.patches[0].p_set).toEqual({ parking: 'Street' })
    expect(db.patches[0].p_unset).toEqual(['covers', 'mikvah'])
  })

  it('writes the phone to its page’s phone field, whatever it is keyed', async () => {
    db.category = [{ ...page, fields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }, { key: 'line', label: 'Call', type: 'tel' }] }]
    await updateEruv('philly', 'cc-uuid', { hotline: '215-555-0100' }, { statusUrl: 'https://cc.example/status', lineUrl: null })
    expect(db.patches[0].p_set).toEqual({ line: '215-555-0100' })
  })

  it('hiding it archives the listing', async () => {
    await updateEruv('philly', 'cc-uuid', { active: false }, { statusUrl: null, lineUrl: null })
    expect(db.updates).toEqual([{ status: 'archived' }])
  })
})

describe('eruvMapsVersion', () => {
  it('changes with what an admin chose about a map, and only that', async () => {
    const before = await eruvMapsVersion('philly')
    expect(before).toMatch(/^[0-9a-f]{12}$/)
    ;(db.resource[0].details as Record<string, unknown>).lineRead = { eruvMap: { file: { lines: [] }, readAt: 'later' } }
    ;(db.resource[0].details as Record<string, unknown>).eruvRead = { eruvStatus: { status: 'down' } }
    expect(await eruvMapsVersion('philly')).toBe(before)
    ;(db.resource[0].details as Record<string, unknown>).eruvMap = { url: 'https://cc.example/map.kml' }
    expect(await eruvMapsVersion('philly')).not.toBe(before)
  })
})
