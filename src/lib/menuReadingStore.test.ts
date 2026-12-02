import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const m = vi.hoisted(() => ({ client: {} as unknown, recordActivity: vi.fn(async (_rows: unknown[]) => [] as number[]) }))
vi.mock('./activityStore', () => ({ recordActivity: m.recordActivity }))
vi.mock('@/lib/listingPatch', () => import('@/test/patchAsWholeWrite'))
vi.mock('./supabase/admin', () => ({ getAdminClient: () => m.client }))
const { dateMenuDishes, fromRow, setMenuDishes, isNoMenu, menuNamesListed, READING_GIVES_UP_MS, READING_NOTE, splitDishes, storedDishes, withMenuChecked, withMenuDishes } = await import('./menuReadingStore')
const { validatedDuring } = await import('./validatedDuring')

// The listing's dishes a menu doesn't name (the user, Oct 21) are kept
// among a reading's dishes, so they need no migration.
describe('dishes a menu doesn’t name, kept with the reading', () => {
  const dishes = [{ name: 'Falafel', quote: 'Falafel in pita', checked: true, onListing: true as const }]

  it('come back apart from the dishes it read', () => {
    const stored = storedDishes(dishes, ['Kugel'])
    expect(stored).toEqual([...dishes, { name: 'Kugel', quote: '', checked: false, missing: true }])
    expect(splitDishes(stored)).toEqual({ dishes, missing: ['Kugel'] })
  })

  it('a reading saved before them has none', () => {
    expect(splitDishes(dishes)).toEqual({ dishes, missing: [] })
    expect(splitDishes(null)).toEqual({ dishes: [], missing: [] })
  })

  it('aren’t dishes: a "No menu" stays one', () => {
    expect(isNoMenu({ status: 'skipped', note: 'No menu', ...splitDishes(storedDishes([], ['Kugel'])) })).toBe(true)
  })

  // Nov 4: "Stop reading it" on a menu that can't be read (an ordering
  // site's) is stopped as "no menu" is, kept apart by its words.
  it('a menu stopped as one that can’t be read isn’t read either', () => {
    expect(isNoMenu({ status: 'skipped', note: 'Can’t be read', dishes: [] })).toBe(true)
  })
})

// Use this, and Edit's Save to the listing (Oct 21): the list set whole.
describe('withMenuDishes', () => {
  const AT = '2026-10-21T12:00:00.000Z'
  const OLD = '2026-10-14T12:00:00.000Z'
  const details = {
    website: 'https://charlie.example',
    dishes: ['Sliders', 'Tofu', 'Laffa Wraps'],
    dishes_sometimes: ['Soup'],
    itemMenu: { dishes: { Sliders: OLD, Tofu: OLD }, dishes_sometimes: { Soup: OLD } },
    itemSeen: { dishes: { 'Laffa Wraps': OLD } },
    itemGone: { dishes: { Tofu: OLD } },
  }

  it('takes a dish off with its dates, and dates the ones its menu names', () => {
    const out = withMenuDishes(details, 'dishes', { always: ['Sliders', 'Laffa Wraps', 'Kofta'], sometimes: ['Soup'] }, { names: ['Sliders', 'Kofta'], at: AT, menuUrl: 'https://charlie.example/menu' })
    expect(out.dishes).toEqual(['Sliders', 'Laffa Wraps', 'Kofta'])
    expect(out.dishes_sometimes).toEqual(['Soup'])
    expect(out.itemMenu).toEqual({ dishes: { Sliders: AT, Kofta: AT }, dishes_sometimes: { Soup: OLD } })
    // Added by hand: no menu date, its own "seen" kept.
    expect(out.itemSeen).toEqual({ dishes: { 'Laffa Wraps': OLD } })
    // Tofu is off, and so is someone's "Not anymore" for it.
    expect(out.itemGone).toBeUndefined()
    expect(out.menuUrl).toBe('https://charlie.example/menu')
    expect(out.website).toBe('https://charlie.example')
  })

  it('dates a dish added by hand as seen, never as on its menu', () => {
    const out = withMenuDishes(details, 'dishes', { always: ['Sliders', 'Kugel'], sometimes: ['Soup'] }, { names: [], seen: ['Kugel'], at: AT, menuUrl: null })
    expect(out.itemSeen).toEqual({ dishes: { Kugel: AT } })
    expect(out.itemMenu).toEqual({ dishes: { Sliders: OLD }, dishes_sometimes: { Soup: OLD } })
  })

  it('moves a dish’s dates with it between always and not always', () => {
    const out = withMenuDishes(details, 'dishes', { always: ['Soup'], sometimes: ['Sliders'] }, { names: [], at: AT, menuUrl: null })
    expect(out.itemMenu).toEqual({ dishes: { Soup: OLD }, dishes_sometimes: { Sliders: OLD } })
    expect(out.menuUrl).toBeUndefined()
  })

  it('leaves no empty "not always" list behind', () => {
    const out = withMenuDishes(details, 'dishes', { always: ['Sliders'], sometimes: [] }, { names: ['Sliders'], at: AT, menuUrl: null })
    expect('dishes_sometimes' in out).toBe(false)
  })
})

// The user, Oct 23: a menu read that agrees dates the dishes it named.
describe('withMenuChecked', () => {
  const AT = '2026-10-23T11:00:00.000Z'
  const details = { dishes: ['Sliders', 'Kugel'], dishes_sometimes: ['Soup'], itemMenu: { dishes: { Sliders: '2026-10-01T00:00:00.000Z' } }, itemSeen: { dishes: { Kugel: '2026-10-02T00:00:00.000Z' } } }

  it('dates each listed dish it names, in either list, any case', () => {
    expect(withMenuChecked(details, 'dishes', ['sliders', 'SOUP', 'Latkes'], AT)).toEqual({
      ...details,
      itemMenu: { dishes: { Sliders: AT }, dishes_sometimes: { Soup: AT } },
    })
  })

  it('leaves a dish it doesn’t name, and its other dates, alone', () => {
    const out = withMenuChecked(details, 'dishes', ['Sliders'], AT)!
    expect(out.itemSeen).toEqual(details.itemSeen)
    expect((out.itemMenu as Record<string, Record<string, string>>).dishes.Kugel).toBeUndefined()
  })

  it('null when nothing moves', () => {
    expect(withMenuChecked(details, 'dishes', ['Latkes'], AT)).toBeNull()
    expect(withMenuChecked({ ...details, itemMenu: { dishes: { Sliders: AT } } }, 'dishes', ['Sliders'], AT)).toBeNull()
  })
})

// Activity (the user, Nov 17): a menu still naming a listing's dishes
// validated it, whether or not the listing shows a date for it ("I don't
// view those as the same thing").
describe('a menu that agrees, for the night', () => {
  const details = { dishes: ['Sliders'], dishes_sometimes: ['Soup'] }

  it('agrees when it names any dish the listing has, in either list, any case', () => {
    expect(menuNamesListed(details, 'dishes', ['soup', 'Latkes'])).toBe(true)
    expect(menuNamesListed(details, 'dishes', ['Latkes'])).toBe(false)
    expect(menuNamesListed({}, 'dishes', ['Sliders'])).toBe(false)
  })

  it('notes the listing for the run though every date was already today’s', async () => {
    const AT = '2026-11-17T07:00:00.000Z'
    const row = { details: { ...details, itemMenu: { dishes: { Sliders: AT } } } }
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: row, error: null }) }
    m.client = { from: () => q }
    const { result, validated } = await validatedDuring(async () => [await dateMenuDishes('philly', 'r1', 'dishes', ['Sliders'], AT), await dateMenuDishes('philly', 'r2', 'dishes', ['Latkes'], AT)])
    expect(result).toEqual([false, false])
    expect(validated).toEqual([{ id: 'r1', boxes: ['menus'] }])
  })
})

// Read in the background (the user, Nov 2): kept as a failed reading with
// a note, so no migration; one that never finished says so.
describe('a menu being read', () => {
  const row = { resource_id: 'r1', status: 'failed' as const, source_url: 'https://rita.example/menu', dishes: [], note: READING_NOTE, model: null, read_at: '2026-11-02T12:00:00.000Z', decided_at: null, decided_by: null }
  const at = (s: number) => Date.parse(row.read_at) + s * 1000

  it('says it’s being read while a read can still be running', () => {
    expect(fromRow(row, at(50))).toMatchObject({ status: 'reading', note: READING_NOTE })
  })

  it('a read that never finished comes back failed, saying to read it again', () => {
    expect(fromRow(row, at(400))).toMatchObject({ status: 'failed', note: expect.stringMatching(/didn’t finish/) })
  })

  it('a reading that failed for its own reasons stays failed', () => {
    expect(fromRow({ ...row, note: 'Saved as its menu link, but it couldn’t be read.' }, at(5)).status).toBe('failed')
  })

  // Nov 4: Insomnia (twice), Shlomo's and Center City Pretzel, each given
  // a menu link, never finished. The read runs after the reply in the same
  // function, and the route stopped at 60s: Insomnia's read takes ~49s on
  // a laptop, more on Vercel with its browser starting cold. A real
  // timeout can't run here, so this pins the two numbers it turned on.
  it('the route lets a slow menu read finish, and only then is it given up', () => {
    const route = readFileSync(join(__dirname, '../app/api/admin/main-dishes/route.ts'), 'utf8')
    const seconds = Number(route.match(/export const maxDuration = (\d+)/)?.[1])
    expect(seconds).toBeGreaterThanOrEqual(180)
    expect(READING_GIVES_UP_MS).toBeGreaterThan(seconds * 1000)
    expect(fromRow(row, at(seconds - 10)).status).toBe('reading')
  })
})

// Dec 2: approving a menu's dishes never reached What changed, which reads
// only the activity log. A decision that changes the lists is logged as an
// edit to the field; one that only agrees with the listing isn't a change.
describe('a menu decision in the activity log', () => {
  const FIELD = { key: 'dishes', label: 'Main dishes' }
  const AT = '2026-12-02T22:00:00.000Z'
  const listing = (details: Record<string, unknown>) => {
    const q = { select: () => q, eq: () => q, update: () => q, maybeSingle: async () => ({ data: { details }, error: null }), then: (r: (v: unknown) => void) => r({ error: null }) }
    m.client = { from: () => q }
  }

  it('says what it added and took off, as an edit to the field', async () => {
    m.recordActivity.mockClear()
    listing({ dishes: ['Burgers', 'Donuts'], dishes_sometimes: ['Soup'] })
    expect(await setMenuDishes('philly', 'r1', FIELD, { always: ['Burgers', 'Wings'], sometimes: ['Soup'] }, { names: ['Burgers', 'Wings'], at: AT, menuUrl: null }, 'me@x.co')).toBe(true)
    expect(m.recordActivity).toHaveBeenCalledWith([
      { community: 'philly', resourceId: 'r1', kind: 'listing_edited', source: 'submission', actorEmail: 'me@x.co', changes: [{ key: 'dishes', label: 'Main dishes', value: 'added Wings; taken off Donuts' }] },
    ])
  })

  it('a dish moved to "not always" is said too', async () => {
    m.recordActivity.mockClear()
    listing({ dishes: ['Burgers', 'Soup'] })
    await setMenuDishes('philly', 'r1', FIELD, { always: ['Burgers'], sometimes: ['Soup'] }, { names: ['Burgers'], at: AT, menuUrl: null }, 'me@x.co')
    expect(m.recordActivity.mock.calls[0][0]).toEqual([expect.objectContaining({ changes: [{ key: 'dishes', label: 'Main dishes', value: 'taken off Soup; not always in stock: added Soup' }] })])
  })

  it('logs nothing when the lists stay as they were, dates and all', async () => {
    m.recordActivity.mockClear()
    listing({ dishes: ['Burgers', 'Wings'], dishes_sometimes: ['Soup'] })
    await setMenuDishes('philly', 'r1', FIELD, { always: ['burgers', 'Wings'], sometimes: ['Soup'] }, { names: ['Burgers', 'Wings'], at: AT, menuUrl: 'https://mikes.example/menu' }, 'me@x.co')
    expect(m.recordActivity.mock.calls.flatMap(([rows]) => rows)).toEqual([])
  })
})
