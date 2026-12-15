import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import type { DirectoryResource } from '@/types'
import { searchAsk } from './askSearch'
import type { SearchLine } from './searchLands'
import { typedParts } from './typedParts'
import type { MinyanSchedule } from './useMinyanSchedule'
import { askStillToday, minyanimFor, minyanimLeftRows, nearestFirst, noMinyanim, openNearest, rowFound, screenCount, typedRows } from './searchScreen'

// The phone's search screen (boards S4–S7, Dec 14): what its rows are.

const restaurant = makeCategory({
  id: 'restaurant',
  label: 'Food Establishment',
  pluralLabel: 'Food',
  detailFields: [
    { key: 't', label: 'Meat, dairy or parve', type: 'tags' },
    { key: 'hours', label: 'Hours', type: 'hours' },
  ],
})
const eruv = makeCategory({ id: 'eruv', label: 'Eruv', pluralLabel: 'Eruvin' })
const hotel = makeCategory({ id: 'hotel', label: 'Hotel', pluralLabel: 'Hotels' })
const categories = [restaurant, eruv, hotel]

const allWeek = (open: string, close: string) => Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open, close }]))
function listing(category: string, name: string, lat: number, details: Record<string, unknown> = {}): DirectoryResource {
  return { id: name, category, name, anchorId: 'community', distance: 0, address: '', geo: { lat, lng: -75.17 }, ...details }
}

const here = { lat: 39.95, lng: -75.17 }
// Further from here as the name goes up the alphabet backwards.
const far = listing('restaurant', 'A Far Dairy', 40.2, { t: ['Dairy'], hours: allWeek('00:00', '23:59') })
const near = listing('restaurant', 'Z Near Dairy', 39.951, { t: ['Dairy'], hours: allWeek('00:00', '23:59') })
const closed = listing('restaurant', 'B Closed Dairy', 40.0, { t: ['Dairy'], hours: {} })
const eruvA = listing('eruv', 'Center City Eruv', 39.95)
const eruvB = listing('eruv', 'Elkins Park Eruv', 40.07)
const hotelNear = listing('hotel', 'Z Hotel', 39.951)
const hotelFar = listing('hotel', 'A Hotel', 40.3)
const listings = [far, near, closed, eruvA, eruvB, hotelNear, hotelFar]

const line = (kind: SearchLine['kind'], extra: Partial<SearchLine> = {}): SearchLine => ({ key: kind, kind, title: '', sub: '', href: null, ...extra })
const ctx = (text: string) => ({ listings, categories, schedule: null, text, from: here })

describe('before typing', () => {
  it('lists a category’s open places nearest first, three at most', () => {
    expect(openNearest(restaurant, listings, new Date(), here).map((l) => l.name)).toEqual(['Z Near Dairy', 'A Far Dairy'])
    expect(openNearest(restaurant, listings, new Date(), here, 1).map((l) => l.name)).toEqual(['Z Near Dairy'])
  })
})

describe('typed', () => {
  it('a category’s hits come nearest first, not alphabetically (board S5)', () => {
    const result = searchAsk(listings, categories, 'dairy')
    const rows = typedRows([line('category', { categoryId: 'restaurant' })], result, ctx('dairy'))
    expect(rows.kind).toBe('listings')
    if (rows.kind !== 'listings') return
    expect(rows.rows.map((r) => r.item.name)).toEqual(['Z Near Dairy', 'B Closed Dairy', 'A Far Dairy'])
  })

  it('a row names no match ("Dairy" on every row), as the page it lands on doesn’t', () => {
    const result = searchAsk(listings, categories, 'dairy')
    const rows = typedRows([line('category', { categoryId: 'restaurant' })], result, ctx('dairy'))
    if (rows.kind !== 'listings') throw new Error(rows.kind)
    expect(rows.rows.every((r) => r.found === null)).toBe(true)
  })

  it('keeps only the day’s hours when a day was asked', () => {
    const found = rowFound({ terms: ['dairy'], items: [{ tag: 'Dairy' }], fields: [{ label: 'Dairy' }], day: { label: 'Sun', windows: [] } } as never)
    expect(found).toEqual({ terms: ['dairy'], items: [], fields: [], day: { label: 'Sun', windows: [] } })
  })

  it('a category named alone lists its places nearest first', () => {
    const rows = typedRows([line('category', { categoryId: 'hotel' })], { ...searchAsk(listings, categories, 'hotels'), hits: [] }, ctx('hotels'))
    if (rows.kind !== 'listings') throw new Error(rows.kind)
    expect(rows.rows.map((r) => r.item.name)).toEqual(['Z Hotel', 'A Hotel'])
  })

  it('an eruv question lists the eruvin the lines name, or every one', () => {
    const one = typedRows([line('eruv', { categoryId: 'eruv', eruvId: eruvB.id })], null, ctx('elkins park eruv'))
    if (one.kind !== 'listings') throw new Error(one.kind)
    expect(one.rows.map((r) => r.item.name)).toEqual(['Elkins Park Eruv'])
    // The eruv in general: the page's line first, then a few eruvin under
    // it (searchLands), and the screen has every one, as the page does.
    const all = typedRows([line('eruv', { categoryId: 'eruv' }), line('eruv', { categoryId: 'eruv', eruvId: eruvA.id })], null, ctx('is the eruv up'))
    if (all.kind !== 'listings') throw new Error(all.kind)
    expect(all.rows.map((r) => r.item.name)).toEqual(['Center City Eruv', 'Elkins Park Eruv'])
  })

  it('anything else shows the lines themselves', () => {
    expect(typedRows([line('about')], null, ctx('who runs this'))).toEqual({ kind: 'lines' })
    expect(typedRows([], null, ctx('x'))).toEqual({ kind: 'lines' })
  })

  it('nearestFirst keeps the order of rows it can’t place', () => {
    const noGeo = { ...hotelFar, id: 'n', name: 'N', geo: undefined } as DirectoryResource
    expect(nearestFirst([{ item: noGeo }, { item: hotelFar }, { item: hotelNear }], here).map((r) => r.item.name)).toEqual(['Z Hotel', 'A Hotel', 'N'])
  })
})

describe('screenCount', () => {
  it('counts the rows the screen shows, or the lines when it shows those', () => {
    const category = makeCategory({ id: 'food' })
    const item = { id: 'a', name: 'A', category: 'food' } as DirectoryResource
    expect(screenCount({ kind: 'listings', rows: [{ item, category }, { item, category }] }, 7)).toBe(2)
    expect(screenCount({ kind: 'lines' }, 7)).toBe(7)
  })
})

describe('noMinyanim', () => {
  const day = { date: '2026-12-14', weekday: 'mon', yomTov: false, cholHamoed: false, festival: null, name: null } as const
  it('says the tefillah asked is over for today, or not listed that day', () => {
    expect(noMinyanim('mincha tonight', day, true)).toBe('No more Mincha today.')
    expect(noMinyanim('minyan', day, true)).toBe('No more minyanim today.')
    expect(noMinyanim('maariv tuesday', { ...day, weekday: 'tue' }, false)).toBe('No Maariv listed on Tuesday.')
  })
})

// Board S8: the letters typed are grey in each row's name.
describe('typedParts', () => {
  const typed = (name: string, q: string) => typedParts(name, q).filter((p) => p.typed).map((p) => p.text)
  it('marks the start of each word the typed word begins', () => {
    expect(typedParts('NY Bagel & Deli Shop', 'bagel')).toEqual([
      { text: 'NY ', typed: false },
      { text: 'Bagel', typed: true },
      { text: ' & Deli Shop', typed: false },
    ])
    expect(typed('The Bagel Spot', 'bag')).toEqual(['Bag'])
  })
  it('only at a word’s start, every typed word', () => {
    expect(typed('Roling’s Bakery', 'kery')).toEqual([])
    expect(typed('NY Bagel & Deli Shop', 'deli bagel')).toEqual(['Bagel', 'Deli'])
  })
  it('ignores accents and case', () => {
    expect(typed('Bar Bombón', 'BOMBON')).toEqual(['Bombón'])
  })
  it('nothing typed, nothing marked', () => {
    expect(typedParts('Chalavita', '')).toEqual([{ text: 'Chalavita', typed: false }])
  })
})

// "mincha" at night ran into "No more Mincha today." and stopped; the
// list now runs on into tomorrow, as Minyanim by time does (board M4,
// the user, Dec 14: "fix both").
describe('a minyan search at night', () => {
  const mon = { date: '2026-12-14', weekday: 'mon', yomTov: false, cholHamoed: false, festival: null, name: null } as const
  const tue = { ...mon, date: '2026-12-15', weekday: 'tue' } as const
  const shul = listing('synagogue', 'Mekor', 39.951)
  const schedule = {
    shuls: [{ id: 'Mekor', name: 'Mekor', minyanim: [{ id: 'm', tefillah: 'mincha', days: ['mon', 'tue'], time: '1:45pm' }, { id: 's', tefillah: 'shacharis', days: ['mon', 'tue'], time: '7:00am' }] }],
    anchors: {},
    season: null,
    week: [mon, tue],
    today: mon,
    tomorrow: tue,
    todayDayKeys: ['mon'],
    tomorrowDayKeys: ['tue'],
    posting: {},
    nowMinutes: 21 * 60,
  } as unknown as MinyanSchedule

  // Search answers today only; tomorrow's is a search of its own, which
  // the screen offers with their count (board T4, Dec 15).
  it('with no day typed, today’s are over and tomorrow’s are a search', () => {
    const found = minyanimFor(schedule, 'mincha', [shul], here)!
    expect(found.slots).toEqual([])
    expect(found.tomorrow).toEqual({ count: 1, label: 'Mincha tomorrow', query: 'mincha tomorrow' })
    expect(minyanimFor(schedule, 'minyan', [shul], here)!.tomorrow).toEqual({ count: 2, label: 'Minyanim tomorrow', query: 'minyan tomorrow' })
    expect(screenCount({ kind: 'minyanim', minyanim: found }, 0)).toBe(0)
  })

  it('the ask is worded for what’s left of the day', () => {
    expect(askStillToday('mincha', 21 * 60)).toBe('Anyone know a Mincha still tonight?')
    expect(askStillToday('minyan', 13 * 60)).toBe('Anyone know a minyan still today?')
  })

  it('a day typed is that day alone', () => {
    expect(minyanimFor(schedule, 'mincha tomorrow', [shul], here)!.tomorrow).toBeUndefined()
  })

  it('“tonight” or “today” asks about today alone, and says it’s over', () => {
    for (const text of ['mincha tonight', 'mincha today', 'shacharis this morning']) {
      const found = minyanimFor(schedule, text, [shul], here)!
      expect(found.tomorrow, text).toBeUndefined()
      expect(found.none, text).toMatch(/^No more .* today\.$/)
    }
  })

  // Search's Right now doesn't turn to tomorrow (the user, Dec 15: "it
  // loses our simplicity that a row changes shape at a certain time").
  it('Right now, before typing: none once today’s are over, not tomorrow’s', () => {
    expect(minyanimLeftRows(schedule)).toBeNull()
  })
})
