import { describe, expect, it } from 'vitest'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import type { CategoryField } from './categories'
import { badgeOrderByShare, candlesToday, initialsOf, isVouchedFor, listingRowFacts, listingRowNote, listingRowNotes, rowItems } from './listingRow'
import type { ZmanimData } from '@/types'
import { placeTime } from '@/test/placeTime'

const hours: CategoryField = { key: 'hours', label: 'Hours', type: 'hours', renderAs: 'row' }
const type: CategoryField = {
  key: 'type',
  label: 'Food type',
  type: 'select',
  renderAs: 'badge',
  filterable: true,
  options: [
    { value: 'meat', label: 'Meat' },
    { value: 'parve', label: 'Parve' },
  ],
}
const cert: CategoryField = {
  key: 'cert',
  label: 'Hechsher',
  type: 'select',
  renderAs: 'badge',
  filterable: true,
  caveat: { flagField: 'partial', noteField: 'partialNote' },
}
const items: CategoryField = {
  key: 'items',
  label: 'Kosher items',
  type: 'tags',
  showCountInHeader: true,
  countLabel: 'kosher item',
  countReplacesKey: 'kosher',
}
const kosher: CategoryField = { key: 'kosher', label: 'Kosher items', type: 'boolean', filterable: true }

// A Friday at 2 PM, local time.
const FRIDAY_2PM = placeTime(2026, 9, 2, 14, 0)
const openFriday = (open: string, close: string) => ({ fri: { open, close } })
const texts = (facts: { text: string }[]) => facts.map((f) => f.text)

describe('listingRowFacts', () => {
  it('reads status, distance, kind of place, in that order', () => {
    const category = makeCategory({ detailFields: [hours, type, cert] })
    const item = makeListing({ hours: openFriday('09:00', '19:00'), milesFromAddress: 1.24, type: 'parve', cert: 'IKC' })
    expect(listingRowFacts(item, category, FRIDAY_2PM)).toEqual([
      { text: 'Open until 7 PM', tone: 'open' },
      { text: '1.2 mi', tone: 'plain', distance: true },
      { text: 'Parve', tone: 'plain', badge: true },
      { text: 'IKC', tone: 'plain', badge: true },
    ])
  })

  it('keeps the minutes when there are some, and says "closes soon" within the hour', () => {
    const category = makeCategory({ detailFields: [hours] })
    expect(texts(listingRowFacts(makeListing({ hours: openFriday('09:00', '18:30') }), category, FRIDAY_2PM))).toEqual(['Open until 6:30 PM'])
    const soon = listingRowFacts(makeListing({ hours: openFriday('09:00', '14:45') }), category, FRIDAY_2PM)
    expect(soon).toEqual([{ text: 'Closes soon · 2:45 PM', tone: 'caution' }])
  })

  // The user, Dec 11: no "before candles" on a Friday; every place shuts
  // before them, and amber made a normal Friday look like a warning.
  it('says a Friday closing time as any day’s, in green', () => {
    const category = makeCategory({ detailFields: [hours] })
    const at = (close: string) => listingRowFacts(makeListing({ hours: openFriday('09:00', close) }), category, FRIDAY_2PM)
    expect(at('16:00')).toEqual([{ text: 'Open until 4 PM', tone: 'open' }])
    expect(texts(at('14:45'))).toEqual(['Closes soon · 2:45 PM'])
  })

  it('says just "Open" for a place open till midnight, not "until 11:59 PM"', () => {
    const category = makeCategory({ detailFields: [hours] })
    expect(texts(listingRowFacts(makeListing({ hours: openFriday('09:00', '23:59') }), category, FRIDAY_2PM))).toEqual(['Open'])
  })

  it('says when a place that isn’t open opens next, for the listing’s top: later today, or the day', () => {
    const category = makeCategory({ detailFields: [hours] })
    const top = { whenOpens: true }
    expect(listingRowFacts(makeListing({ hours: openFriday('16:00', '20:00') }), category, FRIDAY_2PM, top)).toEqual([
      { text: 'Opens 4 PM', tone: 'opens' },
    ])
    const sunday = { fri: { open: '08:00', close: '12:00' }, sun: { open: '10:30', close: '17:00' } }
    expect(texts(listingRowFacts(makeListing({ hours: sunday }), category, FRIDAY_2PM, top))).toEqual(['Opens Sun 10:30 AM'])
  })

  // The user, Dec 12: "people are usually looking to see if it's open or
  // closed". A row says Closed; when it opens is its hover title.
  it('says just "Closed" on a row, with when it opens as the title', () => {
    const category = makeCategory({ detailFields: [hours] })
    const sunday = { fri: { open: '08:00', close: '12:00' }, sun: { open: '10:30', close: '17:00' } }
    expect(listingRowFacts(makeListing({ hours: sunday }), category, FRIDAY_2PM)).toEqual([
      { text: 'Closed', tone: 'opens', title: 'Opens Sun 10:30 AM' },
    ])
  })

  it('leaves out the badge fields a row says elsewhere', () => {
    const category = makeCategory({ detailFields: [type, cert] })
    expect(texts(listingRowFacts(makeListing({ type: 'parve', cert: 'IKC' }), category, FRIDAY_2PM, { omitKeys: ['type'] }))).toEqual(['IKC'])
  })

  // The user, Dec 12: a row with no hours says nothing about them; on some
  // pages "No hours listed" was on almost every row. The opened listing's
  // top still says it.
  it('says nothing on a row for no hours, or hours closed every day; the listing’s top says "No hours listed"', () => {
    const category = makeCategory({ detailFields: [hours] })
    expect(listingRowFacts(makeListing(), category, FRIDAY_2PM)).toEqual([])
    const closedAllWeek = { sun: null, mon: null, tue: null, wed: null, thu: null, fri: null, sat: null }
    expect(listingRowFacts(makeListing({ hours: closedAllWeek }), category, FRIDAY_2PM)).toEqual([])
    expect(texts(listingRowFacts(makeListing(), category, FRIDAY_2PM, { whenOpens: true }))).toEqual(['No hours listed'])
    expect(listingRowFacts(makeListing({ hours: 'Mon–Thu 9–5' }), category, FRIDAY_2PM)).toEqual([])
    // A category without hours says nothing about them.
    expect(listingRowFacts(makeListing(), makeCategory({ detailFields: [] }), FRIDAY_2PM)).toEqual([])
  })

  // Before the page has hydrated there's no time (see useNow): a row built
  // on the server, days before it's read, used to say "Opens Wed 9 AM".
  it('says nothing about open or closed before the time is known, but still says a closure', () => {
    const category = makeCategory({ detailFields: [hours, type] })
    const open = makeListing({ hours: openFriday('09:00', '19:00'), type: 'meat' })
    expect(texts(listingRowFacts(open, category, null))).toEqual(['Meat'])
    expect(texts(listingRowFacts(makeListing(), category, null))).toEqual([])
    expect(texts(listingRowFacts(makeListing({ businessStatus: 'CLOSED_PERMANENTLY' }), category, null))).toEqual(['Permanently closed'])
    expect(listingRowNote(makeListing(), category, null, { flagUnconfirmed: true })).toBeNull()
    expect(candlesToday(null, null)).toBeNull()
  })

  it('puts a closure first, over any hours, red only when it’s permanent', () => {
    const category = makeCategory({ detailFields: [hours] })
    const open = { hours: openFriday('09:00', '19:00') }
    expect(listingRowFacts(makeListing({ ...open, businessStatus: 'CLOSED_TEMPORARILY' }), category, FRIDAY_2PM)).toEqual([
      { text: 'Temporarily closed', tone: 'caution' },
    ])
    expect(listingRowFacts(makeListing({ ...open, businessStatus: 'CLOSED_PERMANENTLY' }), category, FRIDAY_2PM)).toEqual([
      { text: 'Permanently closed', tone: 'closed' },
    ])
  })

  it('puts a shul’s next minyan after its status, before its distance', () => {
    const facts = listingRowFacts(makeListing({ milesFromAddress: 0.4 }), makeCategory(), FRIDAY_2PM, { shul: { text: 'Mincha 6:34 PM', tone: 'minyan' } })
    expect(facts).toEqual([
      { text: 'Mincha 6:34 PM', tone: 'minyan' },
      { text: '0.4 mi', tone: 'plain', distance: true },
    ])
  })

  it('says quietly when a shul has nothing soon', () => {
    const facts = listingRowFacts(makeListing({ milesFromAddress: 2.1 }), makeCategory(), FRIDAY_2PM, { shul: { text: 'Shabbos only', tone: 'quiet' } })
    expect(facts).toEqual([
      { text: 'Shabbos only', tone: 'quiet' },
      { text: '2.1 mi', tone: 'plain', distance: true },
    ])
  })

  it('says a hechsher plainly even with a caveat: the caveat is the third line', () => {
    const category = makeCategory({ detailFields: [cert] })
    const item = makeListing({ cert: 'IKC', partial: true, partialNote: 'Only the bakery case' })
    expect(listingRowFacts(item, category, FRIDAY_2PM)).toEqual([{ text: 'IKC', tone: 'plain', badge: true }])
  })

  it('says the badge fields in the order it is given, the admin’s when none is', () => {
    const category = makeCategory({ detailFields: [type, cert] })
    const item = makeListing({ type: 'meat', cert: 'IKC' })
    expect(texts(listingRowFacts(item, category, FRIDAY_2PM))).toEqual(['Meat', 'IKC'])
    expect(texts(listingRowFacts(item, category, FRIDAY_2PM, { badgeOrder: ['cert', 'type'] }))).toEqual(['IKC', 'Meat'])
  })

  it('leaves out the field the row’s group heading already says', () => {
    const category = makeCategory({ detailFields: [type, cert] })
    const item = makeListing({ type: 'meat', cert: 'IKC' })
    expect(texts(listingRowFacts(item, category, FRIDAY_2PM, { omitKey: 'type' }))).toEqual(['IKC'])
  })

  it('leaves out badge fields that aren’t tied to a filter', () => {
    const category = makeCategory({ detailFields: [{ ...type, filterable: false }] })
    expect(listingRowFacts(makeListing({ type: 'meat' }), category, FRIDAY_2PM)).toEqual([])
  })

  it('counts the items, sometimes ones included, and drops a badge that says the same (the user, Dec 12)', () => {
    const category = makeCategory({ detailFields: [kosher, items] })
    const item = makeListing({ kosher: true, items: ['Milk', 'Challah'], items_sometimes: ['Brie'] })
    expect(texts(listingRowFacts(item, category, FRIDAY_2PM))).toEqual(['3 kosher items'])
  })

  it('keeps the badge while there are no items to name', () => {
    const category = makeCategory({ detailFields: [kosher, items] })
    expect(texts(listingRowFacts(makeListing({ kosher: true, items: [] }), category, FRIDAY_2PM))).toEqual(['Kosher items'])
  })

  it('keeps "Kosher Store" beside the items: it says something they don’t', () => {
    const storeKind: CategoryField = {
      key: 'kosher',
      label: 'Kosher Store',
      type: 'select',
      renderAs: 'badge',
      filterable: true,
      options: [
        { value: 'Kosher Store', label: 'Kosher Store' },
        { value: 'Kosher Items', label: 'Kosher Items' },
      ],
    }
    const category = makeCategory({ detailFields: [storeKind, items] })
    expect(texts(listingRowFacts(makeListing({ kosher: 'Kosher Store', items: ['Premade Shabbat meals'] }), category, FRIDAY_2PM))).toEqual([
      'Kosher Store',
      '1 kosher item',
    ])
    expect(texts(listingRowFacts(makeListing({ kosher: 'Kosher Items', items: ['Challah'] }), category, FRIDAY_2PM))).toEqual(['1 kosher item'])
  })
})

describe('the card’s second line, as the admin chose it (Category pages step 4)', () => {
  it('shows a field put on the card that isn’t a filter, and leaves off a filter taken off it', () => {
    const style: CategoryField = { key: 'style', label: 'Style', type: 'select', renderAs: 'row', options: [{ value: 'sit', label: 'Sit-down' }] }
    const category = makeCategory({ detailFields: [{ ...type, onCard: false }, { ...style, onCard: true }] })
    expect(texts(listingRowFacts(makeListing({ type: 'parve', style: 'sit' }), category, null))).toEqual(['Sit-down'])
  })

  it('keeps the page’s order among the fields on it', () => {
    const category = makeCategory({ detailFields: [cert, type] })
    expect(texts(listingRowFacts(makeListing({ type: 'parve', cert: 'IKC' }), category, null))).toEqual(['IKC', 'Parve'])
  })
})

describe('a restaurant’s dishes stay off the row (the user, Oct 10)', () => {
  const dishes: CategoryField = { key: 'dishes', label: 'Main dishes', type: 'tags', showCountInHeader: true, countLabel: 'dish' }
  const listing = makeListing({ type: 'meat', cert: 'OU', dishes: ['Shawarma', 'Falafel', 'Schnitzel', 'Kebabs', 'Hummus'] })

  it('names none of them, however much room the line has', () => {
    expect(texts(listingRowFacts(listing, makeCategory({ detailFields: [type, cert, dishes] }), null))).toEqual(['Meat', 'OU'])
    expect(texts(listingRowFacts(listing, makeCategory({ detailFields: [type, dishes] }), null))).toEqual(['Meat'])
  })
})

describe('one fact per kind of place (the user, Dec 12)', () => {
  it('says "Bikur cholim" when a bikur cholim section has someone in it, and nothing when none does', () => {
    const bc: CategoryField = { key: 'bikur_cholim', label: 'Bikur cholim help', type: 'contacts', holds: 'bikurCholim' }
    const category = makeCategory({ detailFields: [bc] })
    expect(texts(listingRowFacts(makeListing({ bikur_cholim: [{ name: 'Rivka' }] }), category, null))).toEqual(['Bikur cholim'])
    expect(listingRowFacts(makeListing({ bikur_cholim: [] }), category, null)).toEqual([])
    expect(listingRowFacts(makeListing(), category, null)).toEqual([])
  })

  it('says neither open nor closed for hours split by who they’re for (a mikvah’s), but the listing’s top does', () => {
    const women: CategoryField = { key: 'w', label: 'Women’s', type: 'boolean', renderAs: 'badge', filterable: true, filterLabel: 'Women’s' }
    const womensHours: CategoryField = { key: 'w_hours', label: 'Women’s Hours', type: 'hours', audienceKey: 'w' }
    const category = makeCategory({ detailFields: [hours, women, womensHours] })
    const item = makeListing({ hours: openFriday('09:00', '19:00'), w: true, w_hours: openFriday('09:00', '19:00') })
    expect(texts(listingRowFacts(item, category, FRIDAY_2PM))).toEqual(['Women’s'])
    expect(texts(listingRowFacts(item, category, FRIDAY_2PM, { whenOpens: true }))[0]).toBe('Open until 7 PM')
  })
})

describe('a store’s items get a line of their own (the user, Oct 10)', () => {
  it('even when the facts line has room for them', () => {
    const facts = listingRowFacts(makeListing({ kosher: true, items: ['Milk', 'Challah'] }), makeCategory({ detailFields: [kosher, items] }), FRIDAY_2PM)
    expect(facts).toEqual([{ text: '2 kosher items', tone: 'plain', ownLine: true }])
  })
})

describe('rowItems', () => {
  it('names up to four, or three and how many more', () => {
    expect(rowItems(makeListing({ m: ['Wine', 'Challah', 'Deli', 'Cheese'] }), 'm')).toBe('Wine, challah, deli, cheese')
    expect(rowItems(makeListing({ m: ['Pretzel buns', 'Donuts', 'Brie', 'Milk', 'Eggs', 'Tofu'] }), 'm')).toBe('Pretzel buns, donuts, brie +3')
  })

  it('puts the sometimes items after, marked, and keeps a name’s capitals', () => {
    expect(rowItems(makeListing({ m: ['Prepared Shabbos food', 'Pas Yisroel bread'], m_sometimes: ['Challah'] }), 'm')).toBe(
      'Prepared Shabbos food, Pas Yisroel bread, challah (sometimes)',
    )
  })

  it('writes Title Case items as a list is written, keeping abbreviations', () => {
    expect(rowItems(makeListing({ m: ['Marshmallows', 'Cheddar Cheese', 'Stew Meat', 'OU Chicken'] }), 'm')).toBe(
      'Marshmallows, cheddar cheese, stew meat, OU chicken',
    )
    expect(rowItems(makeListing({ m: ['European Style Butter'] }), 'm')).toBe('European style butter')
  })

  it('is nothing with no items', () => {
    expect(rowItems(makeListing(), 'm')).toBeNull()
  })
})

describe('listingRowNote: a third line only for an exception', () => {
  const partial: CategoryField = { key: 'partial', label: 'Everything here is kosher', type: 'boolean', renderAs: 'hidden' }
  const minyanim: CategoryField = { key: 'minyanim', label: 'Minyanim', type: 'minyanim' }
  const notes: CategoryField = { key: 'notes', label: 'Notes', type: 'textarea', showInHeader: true }
  const tagline: CategoryField = { key: 's', label: 'Short description', type: 'text', showInHeader: true }
  const confirmed = { confirmedAt: '2026-09-01T00:00:00Z' }

  // Not the flag field's label, which is the form's question and may be
  // asked the other way round: that printed "⚠ Everything here is kosher".
  it('says a hechsher doesn’t cover everything, whatever the form calls the flag, with what isn’t on hover', () => {
    const category = makeCategory({ detailFields: [cert, partial] })
    const item = makeListing({ ...confirmed, cert: 'IKC', partial: true, partialNote: 'Only the bakery case' })
    expect(listingRowNote(item, category, FRIDAY_2PM)).toEqual({
      text: 'Some items not certified',
      tone: 'caution',
      kind: 'exception',
      title: 'Only the bakery case',
    })
    expect(listingRowNote(makeListing({ ...confirmed, cert: 'IKC' }), category, FRIDAY_2PM)).toBeNull()
  })

  // The user, Dec 7: "Not everything here is kosher" read as "not kosher",
  // when at most places it's only the drinks. A person picks which; the
  // line says it, and says "not certified", since the places say "not
  // under supervision", which isn't "not kosher".
  it('says which isn’t certified, drinks or food, as a person picked it', () => {
    const kind: CategoryField = { key: 'kind', label: 'Which isn’t certified?', type: 'select', renderAs: 'hidden', options: [{ value: 'drinks', label: 'Drinks' }, { value: 'food', label: 'Food' }] }
    const category = makeCategory({ detailFields: [{ ...cert, caveat: { flagField: 'partial', noteField: 'partialNote', kindField: 'kind' } }, partial, kind] })
    const at = (extra: object) => listingRowNote(makeListing({ ...confirmed, cert: 'IKC', partial: true, ...extra }), category, FRIDAY_2PM)
    expect(at({ kind: 'drinks', partialNote: 'Alcohol not under supervision' })).toEqual({
      text: 'Some drinks not certified',
      tone: 'caution',
      kind: 'exception',
      title: 'Alcohol not under supervision',
    })
    expect(at({ kind: 'food' })?.text).toBe('Some food not certified')
    expect(at({})?.text).toBe('Some items not certified')
  })

  it('says so even when the hechsher is off the second line', () => {
    const category = makeCategory({ detailFields: [{ ...cert, onCard: false }, partial] })
    const item = makeListing({ ...confirmed, cert: 'IKC', partial: true })
    expect(listingRowNote(item, category, FRIDAY_2PM)?.text).toBe('Some items not certified')
  })

  it('says nobody has confirmed a listing, only where the category flags it', () => {
    const category = makeCategory({ detailFields: [] })
    expect(listingRowNote(makeListing(), category, FRIDAY_2PM, { flagUnconfirmed: true })).toEqual({
      text: 'Not confirmed by anyone yet',
      tone: 'quiet',
      kind: 'exception',
    })
    expect(listingRowNote(makeListing(), category, FRIDAY_2PM, { flagUnconfirmed: false })).toBeNull()
    expect(listingRowNote(makeListing(confirmed), category, FRIDAY_2PM, { flagUnconfirmed: true })).toBeNull()
  })

  it('says a shul’s times aren’t confirmed, however recently Google synced it', () => {
    const category = makeCategory({ detailFields: [minyanim] })
    const shul = makeListing({ minyanim: [{ tefillah: 'mincha', time: '1:30pm', days: ['fri'] }], googleSyncedAt: '2026-10-02T06:00:00Z' })
    expect(listingRowNote(shul, category, FRIDAY_2PM)?.text).toBe('Times not confirmed by anyone yet')
    expect(listingRowNote({ ...shul, ...confirmed }, category, FRIDAY_2PM)).toBeNull()
  })

  // The user, Oct 23: a date is the date of what it's beside. The row says
  // the times' own date, not another box's or one a check gave the whole
  // listing.
  it('a shul’s times go by their own boxes’ dates', () => {
    const category = makeCategory({ detailFields: [minyanim] })
    const shul = makeListing({ minyanim: [{ tefillah: 'mincha', time: '1:30pm', days: ['fri'] }] })
    expect(listingRowNote({ ...shul, sectionConfirmed: { weekday: '2026-10-01T06:00:00Z' } }, category, FRIDAY_2PM)).toBeNull()
    expect(listingRowNote({ ...shul, sectionConfirmed: { contact: '2026-10-01T06:00:00Z' } }, category, FRIDAY_2PM)?.text).toBe('Times not confirmed by anyone yet')
    const checkedWhole = { confirmedAt: '2026-10-01T06:00:00Z', confirmedFrom: { from: 'Mekor Habracha', at: '2026-10-01T06:00:00Z' } }
    expect(listingRowNote({ ...shul, ...checkedWhole }, category, FRIDAY_2PM)?.text).toBe('Times not confirmed by anyone yet')
  })

  it('gives a shul’s own note on its davening the line, after unconfirmed times', () => {
    const category = makeCategory({ detailFields: [minyanim] })
    const shul = makeListing({ ...confirmed, minyanim: [{ tefillah: 'mincha', time: 'Call to confirm', days: ['fri'] }] })
    expect(listingRowNote(shul, category, FRIDAY_2PM, { shulNote: 'Mincha today: call to confirm' })).toEqual({
      text: 'Mincha today: call to confirm',
      tone: 'quiet',
      kind: 'exception',
    })
    const unconfirmed = { ...shul, confirmedAt: undefined }
    expect(listingRowNote(unconfirmed, category, FRIDAY_2PM, { shulNote: 'Zoom' })?.text).toBe('Times not confirmed by anyone yet')
  })

  it('otherwise shows the admin’s note: a longer one quoted as someone’s report, a tagline as is', () => {
    const hotel = makeCategory({ detailFields: [notes] })
    expect(listingRowNote(makeListing({ ...confirmed, notes: 'Electronic keys, but reception will open the door' }), hotel, FRIDAY_2PM)).toEqual({
      text: '“Electronic keys, but reception will open the door”',
      tone: 'quote',
      kind: 'note',
    })
    const food = makeCategory({ detailFields: [tagline] })
    expect(listingRowNote(makeListing({ ...confirmed, s: 'Vegan pizzeria' }), food, FRIDAY_2PM)).toEqual({ text: 'Vegan pizzeria', tone: 'quiet', kind: 'note' })
  })

  it('puts the exception before the note: one line at most', () => {
    const category = makeCategory({ detailFields: [cert, partial, notes] })
    const item = makeListing({ ...confirmed, cert: 'IKC', partial: true, notes: 'Lovely' })
    expect(listingRowNote(item, category, FRIDAY_2PM)?.text).toBe('Some items not certified')
  })
})

describe('listingRowNotes: the short description stays beside the kosher caveat', () => {
  const partial: CategoryField = { key: 'partial', label: 'Everything here is kosher', type: 'boolean', renderAs: 'hidden' }
  const tagline: CategoryField = { key: 's', label: 'Short description', type: 'text', showInHeader: true }
  const confirmed = { confirmedAt: '2026-09-01T00:00:00Z' }

  it('puts the description first and the caveat at the bottom, under it', () => {
    const category = makeCategory({ detailFields: [cert, partial, tagline] })
    const item = makeListing({ ...confirmed, cert: 'IKC', partial: true, s: 'Coffee bar' })
    expect(listingRowNotes(item, category, FRIDAY_2PM).map((n) => n.text)).toEqual(['Coffee bar', 'Some items not certified'])
  })

  it('is the caveat alone with no description, and one line for any other exception', () => {
    const category = makeCategory({ detailFields: [cert, partial, tagline] })
    expect(listingRowNotes(makeListing({ ...confirmed, cert: 'IKC', partial: true }), category, FRIDAY_2PM).map((n) => n.text)).toEqual(['Some items not certified'])
    expect(listingRowNotes(makeListing({ s: 'Coffee bar' }), category, FRIDAY_2PM, { flagUnconfirmed: true }).map((n) => n.text)).toEqual(['Not confirmed by anyone yet'])
    expect(listingRowNotes(makeListing({ ...confirmed }), category, FRIDAY_2PM)).toEqual([])
  })
})

describe('candlesToday', () => {
  const zmanim = (over: Partial<ZmanimData>): ZmanimData =>
    ({ shabbos: { candleLighting: null, havdalah: null }, holidayPeriod: null, ...over }) as unknown as ZmanimData
  const friday = placeTime(2026, 9, 2, 14, 0)
  const local = (h: number, m: number, day = 2) => placeTime(2026, 9, day, h, m).toISOString()

  it('is tonight’s candle lighting on a Friday', () => {
    expect(candlesToday(zmanim({ shabbos: { candleLighting: { label: 'Friday', time: '6:10 PM', iso: local(18, 10) }, havdalah: null } }), friday)).toBe(18 * 60 + 10)
  })

  it('is erev Yom Tov’s, from the holiday’s own candle lightings', () => {
    const erev = placeTime(2026, 9, 1, 14, 0)
    const yt = zmanim({
      shabbos: { candleLighting: { label: 'Friday', time: '6:10 PM', iso: local(18, 10) }, havdalah: null },
      holidayPeriod: {
        name: 'Sukkot',
        begins: { label: 'Thursday', time: '6:12 PM', iso: local(18, 12, 1) },
        candleLightings: [{ label: 'Thursday', time: '6:12 PM', iso: local(18, 12, 1) }],
        ends: { label: 'Saturday', time: '7:10 PM', iso: local(19, 10, 3) },
      },
    })
    expect(candlesToday(yt, erev)).toBe(18 * 60 + 12)
  })

  it('is nothing on another day, or before the zmanim arrive', () => {
    const thursday = placeTime(2026, 9, 1, 14, 0)
    expect(candlesToday(zmanim({ shabbos: { candleLighting: { label: 'Friday', time: '6:10 PM', iso: local(18, 10) }, havdalah: null } }), thursday)).toBeNull()
    expect(candlesToday(null, friday)).toBeNull()
  })
})

describe('isVouchedFor', () => {
  it('is a person’s confirmation, or a Google refresh in the last two weeks', () => {
    expect(isVouchedFor(makeListing({ confirmedAt: '2025-01-01T00:00:00Z' }), FRIDAY_2PM)).toBe(true)
    expect(isVouchedFor(makeListing({ googleSyncedAt: '2026-09-25T06:00:00Z' }), FRIDAY_2PM)).toBe(true)
    // Google stopped refreshing it on Sep 10: it has lost the place.
    expect(isVouchedFor(makeListing({ googleSyncedAt: '2026-09-10T06:00:00Z' }), FRIDAY_2PM)).toBe(false)
    expect(isVouchedFor(makeListing(), FRIDAY_2PM)).toBe(false)
  })
})

describe('initialsOf', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf("Shlomo's Fish Market")).toBe('SF')
    expect(initialsOf('Mekor Habracha')).toBe('MH')
  })

  it('skips a leading "The"', () => {
    expect(initialsOf('The Kosher Grill')).toBe('KG')
  })

  it('takes two letters of a one-word name', () => {
    expect(initialsOf('ALDI')).toBe('AL')
    expect(initialsOf('Goldie')).toBe('GO')
  })

  it('never comes back empty', () => {
    expect(initialsOf('—')).toBe('?')
  })
})

describe('listingRowFacts: an event (board N6)', () => {
  const fields: CategoryField[] = [
    { key: 'when', label: 'When', type: 'when', renderAs: 'row' },
    { key: 'host', label: 'Hosted by', type: 'host', renderAs: 'row' },
  ]
  it('leads with its time, then its host; the day is the heading’s', () => {
    const cat = makeCategory({ detailFields: fields })
    const item = makeListing({ when: { date: '2026-12-09', start: '19:30', end: '21:00' }, host: { id: 'h1', name: 'Lower Merion Synagogue' } })
    const texts = listingRowFacts(item, cat, null).map((f) => f.text)
    expect(texts.slice(0, 2)).toEqual(['7:30 PM–9 PM', 'Lower Merion Synagogue'])
  })
  it('says nothing of a time or host it wasn’t given', () => {
    const cat = makeCategory({ detailFields: fields })
    const texts = listingRowFacts(makeListing({ when: { date: '2026-12-09' } }), cat, null).map((f) => f.text)
    expect(texts).not.toContain('')
    expect(texts.some((t) => /PM|AM|Synagogue/.test(t))).toBe(false)
  })
})

describe('badgeOrderByShare', () => {
  // A phone's facts line drops whole facts from its end (Dec 8), so the
  // field most of the page's places share goes last: on Food, the type of
  // place every restaurant has, not Meat/Dairy/Parve.
  it('puts the field most places share last', () => {
    const category = makeCategory({ detailFields: [type, cert] })
    const items = [
      makeListing({ type: 'meat', cert: 'IKC' }),
      makeListing({ type: 'parve', cert: 'IKC' }),
      makeListing({ type: 'meat', cert: 'IKC' }),
    ]
    expect(badgeOrderByShare(category, items)).toEqual(['type', 'cert'])
  })

  it('keeps the admin’s order on a tie, and counts a yes/no field’s yeses', () => {
    const category = makeCategory({ detailFields: [type, cert, kosher] })
    const items = [makeListing({ type: 'meat', cert: 'IKC', kosher: true }), makeListing({ type: 'parve', cert: 'OU' })]
    expect(badgeOrderByShare(category, items)).toEqual(['type', 'cert', 'kosher'])
  })
})

describe('listingRowFacts — a search asked of a day (Dec 14)', () => {
  it('says that day’s hours, not whether it’s open now', () => {
    const category = makeCategory({ detailFields: [hours] })
    const item = makeListing({ hours: { ...openFriday('09:00', '13:00'), sun: { open: '10:00', close: '15:00' } } })
    // Friday 2 PM: closed now, but the question was Sunday.
    const day = { label: 'Sunday', windows: [{ label: '', opens: '10:00 AM', closes: '3:00 PM' }] }
    expect(texts(listingRowFacts(item, category, FRIDAY_2PM, { day }))).toEqual(['Sun 10 AM–3 PM'])
    expect(texts(listingRowFacts(item, category, FRIDAY_2PM))).toEqual(['Closed'])
  })

  it('says till midnight as midnight, not 11:59 PM', () => {
    const category = makeCategory({ detailFields: [hours] })
    const day = { label: 'Sunday', windows: [{ label: '', opens: '12:00 PM', closes: '11:59 PM' }] }
    expect(texts(listingRowFacts(makeListing({ hours: {} }), category, FRIDAY_2PM, { day }))).toEqual(['Sun 12 PM–midnight'])
  })
})
