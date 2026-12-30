import { describe, expect, it } from 'vitest'
import { makeListing } from '@/test/providerFixtures'
import { boxDate, confirmedAnywhere, confirmedByFor, hasAnyDate, sectionConfirmedAt, sectionSource, timesConfirmedAt, withSourceBoxDated } from './boxDates'

// The user, Oct 23: "We're dating what we're checking. We're not dating a
// whole listing." Each box shows the date of what it shows.
const OCT = (d: number) => `2026-10-${String(d).padStart(2, '0')}T12:00:00.000Z`

describe('a box’s date', () => {
  // Sweet Box, Oct 23: Mekor Habracha read its hechsher and its description
  // said "Confirmed by Mekor Habracha, Oct 23".
  it('a date a check gave the whole listing (before Oct 23) is no box’s', () => {
    const bakery = makeListing({ confirmedAt: OCT(23), confirmedFrom: { from: 'Mekor Habracha', at: OCT(23) } })
    expect(sectionConfirmedAt(bakery, 'description')).toBeUndefined()
    expect(boxDate(bakery, 'description')).toEqual({ confirmedAt: undefined, source: undefined, by: undefined })
  })

  it('a check’s date is its box’s alone, said by name', () => {
    const shul = makeListing({ sectionConfirmed: { weekday: OCT(23) }, sectionFrom: { weekday: { from: 'Lower Merion Synagogue', at: OCT(23) } } })
    expect(boxDate(shul, 'weekday')).toEqual({ confirmedAt: OCT(23), source: { from: 'Lower Merion Synagogue', at: OCT(23) }, by: undefined })
    expect(sectionConfirmedAt(shul, 'contact')).toBeUndefined()
  })

  // The user, Dec 16: a read of the place's own website was named for the
  // place ("Confirmed by Mekor Habracha"), as if the shul had confirmed it.
  // Only a person confirms (AI rule 5); another source keeps its name.
  it('a check of the place’s own website, named for the place before Dec 16, says their website', () => {
    const shul = makeListing({ name: 'Mekor Habracha', sectionConfirmed: { weekday: OCT(23), kosher: OCT(23) }, sectionFrom: { weekday: { from: 'Mekor Habracha', at: OCT(23) }, kosher: { from: 'Keystone-K', at: OCT(23) } } })
    expect(sectionSource(shul, 'weekday')).toEqual({ from: 'their website', at: OCT(23) })
    expect(sectionSource(shul, 'kosher')).toEqual({ from: 'Keystone-K', at: OCT(23) })
  })

  it('a visitor’s Yes after the check is the visitor’s', () => {
    const shul = makeListing({ sectionConfirmed: { weekday: OCT(23) }, sectionFrom: { weekday: { from: 'A shul', at: OCT(20) } } })
    expect(sectionSource(shul, 'weekday')).toBeUndefined()
    expect(confirmedByFor(shul, 'weekday')).toEqual({ by: 'visitor', at: OCT(23) })
  })

  it('a person’s date for the whole place still stands for any box with none later', () => {
    const by = { by: 'edit' as const, at: OCT(16) }
    const place = makeListing({ confirmedAt: OCT(16), confirmedBy: by, sectionConfirmed: { weekday: OCT(10) } })
    expect(boxDate(place, 'about')).toEqual({ confirmedAt: OCT(16), source: undefined, by })
    expect(boxDate(place, 'weekday')).toEqual({ confirmedAt: OCT(16), source: undefined, by })
  })
})

describe('a shul’s times', () => {
  it('the later of its weekday and Shabbos boxes, never another box’s', () => {
    expect(timesConfirmedAt(makeListing({ sectionConfirmed: { weekday: OCT(3), shabbos: OCT(9), about: OCT(20) } }))).toBe(OCT(9))
    expect(timesConfirmedAt(makeListing({ sectionConfirmed: { about: OCT(20) } }))).toBeUndefined()
    expect(timesConfirmedAt(makeListing({ confirmedAt: OCT(20), confirmedFrom: { from: 'A shul', at: OCT(20) } }))).toBeUndefined()
  })
})

describe('whether a place carries a date at all', () => {
  it('a box’s, a dish’s, a person’s, or Google’s', () => {
    expect(confirmedAnywhere(makeListing({ sectionConfirmed: { kosher: OCT(1) } }))).toBe(true)
    expect(confirmedAnywhere(makeListing({ itemMenu: { dishes: { Kugel: OCT(1) } } }))).toBe(true)
    expect(confirmedAnywhere(makeListing({ confirmedAt: OCT(1) }))).toBe(true)
    expect(confirmedAnywhere(makeListing({ googleSyncedAt: OCT(1) }))).toBe(false)
    expect(hasAnyDate(makeListing({ googleSyncedAt: OCT(1) }))).toBe(true)
    expect(hasAnyDate(makeListing({}))).toBe(false)
  })
})

// The user, Nov 5: the Kosher Grill's phone, read off its website and
// approved that morning, and its Contact box said "Not confirmed yet".
describe('an approved change from an outside source', () => {
  const before = { sectionConfirmed: { kosher: OCT(1) }, sectionFrom: { kosher: { from: 'Keystone-K', at: OCT(1) } } }

  it('dates the box it changed, by that source, and keeps the others', () => {
    const after = withSourceBoxDated(before, { named: 'The Kosher Grill', section: { section: 'contact' } }, OCT(5))
    expect(boxDate(makeListing(after), 'contact')).toEqual({ confirmedAt: OCT(5), source: { from: 'The Kosher Grill', at: OCT(5) }, by: undefined })
    expect(sectionConfirmedAt(makeListing(after), 'kosher')).toBe(OCT(1))
  })

  it('keeps the fields the source gave with the box’s date (design step 3)', () => {
    const after = withSourceBoxDated(before, { named: 'The Kosher Grill' }, OCT(5), ['contact'], ['phone'])
    expect(sectionSource(makeListing(after), 'contact')).toEqual({ from: 'The Kosher Grill', at: OCT(5), facts: ['phone'] })
  })

  it('a shul’s part dates that part’s box', () => {
    const after = withSourceBoxDated({}, { named: 'Kol Tzedek', part: { part: 'week' } }, OCT(5))
    expect(sectionConfirmedAt(makeListing(after), 'week')).toBe(OCT(5))
  })

  it('dates each box holding what it gave (Dec 6, an event from a calendar)', () => {
    const after = withSourceBoxDated(before, { named: 'BZBI' }, OCT(5), ['contact'])
    expect(boxDate(makeListing(after), 'contact')).toEqual({ confirmedAt: OCT(5), source: { from: 'BZBI', at: OCT(5) }, by: undefined })
    expect(withSourceBoxDated(before, {}, OCT(5), ['contact'])).toBe(before)
  })

  it('a person’s change, or one that names no box, dates no box', () => {
    expect(withSourceBoxDated(before, { section: { section: 'contact' } }, OCT(5))).toBe(before)
    expect(withSourceBoxDated(before, { named: 'Refuah' }, OCT(5))).toBe(before)
  })
})
