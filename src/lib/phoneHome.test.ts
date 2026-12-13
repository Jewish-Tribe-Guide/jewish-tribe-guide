import { describe, expect, it } from 'vitest'
import type { CategoryField } from './categories'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import type { Eruv } from './eruv'
import { eruvSummary, openNowRows, rightNowChosen, rightNowDay, rightNowPicks, greeting, lastChecks, sourcesRead, sourcesSentence } from './phoneHome'
import { placeTime } from '@/test/placeTime'

const NY = 'America/New_York'
const DAY = 24 * 60 * 60 * 1000

describe('the greeting at the top', () => {
  // Philadelphia in December is UTC-5.
  const at = (iso: string) => Date.parse(iso)
  it('morning, afternoon, evening and night, by the community’s clock', () => {
    expect(greeting(at('2026-12-13T14:00:00Z'), NY)).toEqual({ hello: 'Good morning', when: 'Sunday morning' })
    expect(greeting(at('2026-12-13T18:30:00Z'), NY)).toEqual({ hello: 'Good afternoon', when: 'Sunday afternoon' })
    expect(greeting(at('2026-12-13T23:00:00Z'), NY)).toEqual({ hello: 'Good evening', when: 'Sunday evening' })
    expect(greeting(at('2026-12-14T03:00:00Z'), NY)).toEqual({ hello: 'Good evening', when: 'Sunday night' })
  })
  it('after midnight it is still the night before, until 5am', () => {
    expect(greeting(at('2026-12-14T06:30:00Z'), NY)).toEqual({ hello: 'Good evening', when: 'Sunday night' })
    expect(greeting(at('2026-12-14T10:00:00Z'), NY)).toEqual({ hello: 'Good morning', when: 'Monday morning' })
  })
  it('nothing before there’s a clock', () => {
    expect(greeting(null, NY)).toBeNull()
  })
})

describe('right now, on a weekday: what’s open', () => {
  const hours: CategoryField = { key: 'hours', label: 'Hours', type: 'hours' }
  const meatDairy: CategoryField = {
    key: 't',
    label: 'Type',
    type: 'select',
    filterable: true,
    options: [
      { value: 'Meat', label: 'Meat' },
      { value: 'Dairy', label: 'Dairy' },
      { value: 'Parve', label: 'Parve' },
    ],
  }
  const kosherType: CategoryField = {
    key: 'isKosher',
    label: 'Kosher Store',
    type: 'select',
    filterable: true,
    options: [
      { value: 'Kosher Store', label: 'Kosher Store' },
      { value: 'Kosher Items', label: 'Kosher Items' },
      { value: 'Other', label: 'Other' },
    ],
  }
  const food = makeCategory({ id: 'food', label: 'Food', detailFields: [hours, meatDairy] })
  const grocery = makeCategory({ id: 'grocery', label: 'Grocery', detailFields: [hours, kosherType] })
  const hotels = makeCategory({ id: 'hotels', label: 'Hotels', detailFields: [hours] })
  const shuls = makeCategory({ id: 'shuls', label: 'Synagogues', detailFields: [] })
  const eruv = makeCategory({ id: 'eruv', kind: 'listing', detailFields: [hours] })
  // Open every day, 9 AM to 9 PM.
  const open = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '09:00', close: '21:00' }]))
  const shut = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '06:00', close: '07:00' }]))
  const place = (id: string, category: string, h: unknown, extra: Record<string, unknown> = {}) => makeListing({ id, category, hours: h, ...extra })
  // Local time, as every hours test: open is read off the device's clock.
  const lunch = placeTime(2026, 9, 13, 12, 30)

  it('the first two categories with hours, in the admin’s order, broken down by their first pick-list', () => {
    const listings = [
      place('a', 'food', open, { t: 'Meat' }),
      place('b', 'food', open, { t: 'Dairy' }),
      place('c', 'food', open, { t: 'Dairy' }),
      place('d', 'food', shut, { t: 'Parve' }),
      place('e', 'grocery', open, { isKosher: 'Kosher Store' }),
      place('f', 'grocery', open, { isKosher: 'Kosher Items' }),
      place('g', 'grocery', open, { isKosher: 'Kosher Items' }),
      place('h', 'hotels', open),
    ]
    const rows = openNowRows(listings, [shuls, eruv, food, grocery, hotels], lunch)
    expect(rows.map((r) => [r.category.id, r.open, r.parts])).toEqual([
      ['food', 3, ['1 meat', '2 dairy']],
      ['grocery', 3, ['1 kosher store', '2 kosher items']],
    ])
  })

  // Board V3 (the user, Nov 15): overnight the card used to go. A category
  // with nothing open keeps its row and says when its first place opens.
  it('a category with nothing open says when its first place opens, and keeps its place', () => {
    const rows = openNowRows([place('a', 'food', shut, { name: 'Early' }), place('b', 'grocery', open), place('c', 'hotels', open)], [food, grocery, hotels], lunch)
    expect(rows.map((r) => [r.category.id, r.open, r.opens])).toEqual([
      ['food', 0, { at: 'Wed 6 AM', first: 'Early' }],
      ['grocery', 1, undefined],
    ])
  })

  it('overnight: the soonest of several, today’s time with no day; a place Google says is closed doesn’t count', () => {
    const three = placeTime(2026, 9, 13, 3, 0)
    const at = (o: string) => Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: o, close: '21:00' }]))
    const rows = openNowRows(
      [
        place('a', 'food', at('09:00'), { name: 'Nine' }),
        place('b', 'food', at('07:30'), { name: 'Half seven' }),
        place('c', 'food', at('05:00'), { name: 'Shut for good', businessStatus: 'CLOSED_PERMANENTLY' }),
      ],
      [food],
      three,
    )
    expect(rows).toEqual([expect.objectContaining({ open: 0, opens: { at: '7:30 AM', first: 'Half seven' } })])
  })

  it('a category whose places say no hours is skipped; one without a pick-list has no breakdown', () => {
    const rows = openNowRows([place('a', 'food', undefined), place('b', 'grocery', open), place('c', 'hotels', open)], [food, grocery, hotels], lunch)
    expect(rows.map((r) => [r.category.id, r.parts])).toEqual([
      ['grocery', []],
      ['hotels', []],
    ])
  })

  // The user, Oct 17: that we know what's on the shelf is the point, and a
  // small honest number grows. Counted across every store, open or not,
  // each item once whatever its spelling, in the admin's word for one.
  it('a category that keeps a list of items says how many different ones it tracks instead', () => {
    const items: CategoryField = { key: 'm', label: 'Kosher items available', type: 'tags', showCountInHeader: true, countLabel: 'kosher item' }
    const stores = makeCategory({ id: 'grocery', detailFields: [hours, kosherType, items] })
    const listings = [
      place('a', 'grocery', open, { isKosher: 'Kosher Store', m: ['Challah', 'Wine'] }),
      place('b', 'grocery', open, { isKosher: 'Kosher Items', m: ['challah ', 'Chicken'], m_sometimes: ['Brisket'] }),
      place('c', 'grocery', shut, { m: ['Deli'] }),
    ]
    expect(openNowRows(listings, [stores], lunch)[0].parts).toEqual(['5 kosher items tracked'])
    const dishes = makeCategory({ id: 'grocery', detailFields: [hours, { ...items, countLabel: 'dish' }] })
    expect(openNowRows([place('a', 'grocery', open, { m: ['Pizza'] }), place('b', 'grocery', open, { m: ['Falafel'] })], [dishes], lunch)[0].parts).toEqual(['2 dishes tracked'])
    // None listed yet: the pick-list's breakdown, as before.
    expect(openNowRows([place('a', 'grocery', open, { isKosher: 'Kosher Store' })], [stores], lunch)[0].parts).toEqual(['1 kosher store'])
  })

  it('at most three parts', () => {
    const four: CategoryField = { ...meatDairy, options: ['A', 'B', 'C', 'D'].map((v) => ({ value: v, label: v })) }
    const cat = makeCategory({ id: 'food', detailFields: [hours, four] })
    const rows = openNowRows(['A', 'B', 'C', 'D'].map((t, i) => place(`p${i}`, 'food', open, { t })), [cat], lunch)
    expect(rows[0].parts).toEqual(['1 a', '1 b', '1 c'])
  })
})

// Board V1 (the user, Nov 15): the admin picks what Right now answers, from
// the categories that can say something about now.
describe('what Right now can answer, and what the admin chose', () => {
  const hours: CategoryField = { key: 'hours', label: 'Hours', type: 'hours' }
  const minyanim: CategoryField = { key: 'minyanim', label: 'Minyanim', type: 'minyanim' }
  const food = makeCategory({ id: 'food', detailFields: [hours] })
  const grocery = makeCategory({ id: 'grocery', detailFields: [hours] })
  const hotels = makeCategory({ id: 'hotels', detailFields: [hours] })
  const shuls = makeCategory({ id: 'shuls', detailFields: [hours, minyanim] })
  const eruv = makeCategory({ id: 'eruv', kind: 'listing', detailFields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }] })
  const plain = makeCategory({ id: 'plain', detailFields: [] })
  const open = { mon: { open: '09:00', close: '21:00' } }
  const listings = [
    makeListing({ id: 'a', category: 'food', hours: open }),
    makeListing({ id: 'b', category: 'grocery', hours: open }),
    makeListing({ id: 'c', category: 'hotels' }),
    makeListing({ id: 'd', category: 'shuls', minyanim: [{ name: 'Shacharis', time: '07:00', days: ['mon'] }] }),
    makeListing({ id: 'e', category: 'plain' }),
  ]
  const all = [shuls, food, plain, hotels, grocery, eruv]

  it('the ones that can, in the admin’s order: hours that places fill in, the minyan page, the eruv', () => {
    expect(rightNowPicks(all, listings).map((p) => [p.category.id, p.answer])).toEqual([
      ['shuls', 'minyan'],
      ['food', 'open'],
      ['grocery', 'open'],
      ['eruv', 'eruv'],
    ])
  })

  it('no choice: the first two whose places say their hours, as before', () => {
    expect(rightNowChosen([food, plain, hotels, grocery], listings, null).map((p) => p.category.id)).toEqual(['food', 'grocery'])
  })

  it('the admin’s choice, in their order, leaving out what’s gone or can’t answer', () => {
    expect(rightNowChosen(all, listings, ['eruv', 'shuls']).map((p) => [p.category.id, p.answer])).toEqual([
      ['eruv', 'eruv'],
      ['shuls', 'minyan'],
    ])
    expect(rightNowChosen(all, listings, ['deleted', 'hotels', 'grocery']).map((p) => p.category.id)).toEqual(['grocery'])
    expect(rightNowChosen(all, listings, [])).toEqual([])
  })
})

describe('the label over Right now', () => {
  // No Hebrew date (the user, Oct 18: the phone home read as too Jewish for
  // everyone it serves).
  it('just the weekday', () => {
    expect(rightNowDay(Date.parse('2026-10-13T16:30:00Z'), NY, false)).toBe('Tuesday')
  })

  it('Saturday is Shabbos while it is Shabbos', () => {
    expect(rightNowDay(Date.parse('2026-10-17T15:00:00Z'), NY, true)).toBe('Shabbos')
  })

  // The user, Nov 14: after havdalah Right now shows what's open, under
  // "Shabbos". It's Saturday night.
  it('Saturday after havdalah is Saturday', () => {
    expect(rightNowDay(Date.parse('2026-10-18T00:30:00Z'), NY, false)).toBe('Saturday')
  })

  it('nothing before there’s a clock', () => {
    expect(rightNowDay(null, NY, false)).toBeNull()
  })
})

describe('the eruvim, on the Friday card, for someone who hasn’t said where they are', () => {
  // Friday Oct 16, 2026, 1:30 PM in New York; candles 6:01 PM.
  const now = new Date('2026-10-16T13:30:00-04:00')
  const candles = Date.parse('2026-10-16T18:01:00-04:00')
  const checked = '2026-10-16T13:25:00-04:00'
  const eruv = (name: string, over: Partial<Eruv> = {}): Eruv => ({
    id: name.toLowerCase(),
    name: `${name} Eruv`,
    category: 'eruv-information',
    hotline: null,
    statusUrl: `https://${name.toLowerCase()}.example/`,
    statusDated: false,
    status: 'up',
    statusWords: 'Up',
    statusPostedOn: null,
    statusCheckedAt: checked,
    statusErrorAt: null,
    statusError: null,
    ...over,
  })
  const phoneOnly = (name: string) => eruv(name, { statusUrl: null, status: null, statusCheckedAt: null, hotline: '(215) 333-ERUV' })

  it('counts them by what each status honestly is: a hotline-only eruv is “by phone”', () => {
    const all = [eruv('Center City'), eruv('University City'), eruv('Lower Merion', { statusDated: true, statusPostedOn: '2026-10-16' }), phoneOnly('Northeast'), phoneOnly('Elkins Park')]
    expect(eruvSummary(all, now, NY, candles)).toEqual({
      down: null,
      parts: [
        { tone: 'green', text: '3 up' },
        { tone: 'grey', text: '2 by phone' },
      ],
    })
  })

  it('one that’s down is named first, not counted', () => {
    const all = [eruv('Center City'), eruv('Lower Merion', { status: 'down' }), phoneOnly('Northeast')]
    expect(eruvSummary(all, now, NY, candles)).toEqual({
      down: 'Lower Merion Eruv is down',
      parts: [
        { tone: 'green', text: '1 up' },
        { tone: 'grey', text: '1 by phone' },
      ],
    })
    expect(eruvSummary([eruv('A', { status: 'down' }), eruv('B', { status: 'down' })], now, NY, candles)?.down).toBe('A Eruv and B Eruv are down')
  })

  // Friday morning, before an eruv that dates its post has posted; and one
  // whose page couldn't be read.
  it('not posted yet this week, and couldn’t be read, are said as such', () => {
    const all = [eruv('Lower Merion', { statusDated: true, statusPostedOn: '2026-10-09' }), eruv('Center City', { statusErrorAt: '2026-10-16T13:26:00-04:00', statusError: '404' })]
    expect(eruvSummary(all, now, NY, candles)?.parts).toEqual([
      { tone: 'amber', text: '1 not posted yet' },
      { tone: 'amber', text: '1 couldn’t be read' },
    ])
  })

  it('nothing without eruvim', () => {
    expect(eruvSummary([], now, NY, candles)).toBeNull()
  })
})

describe('how this guide stays right: what it checked this week', () => {
  const now = Date.parse('2026-10-16T17:30:00Z')
  const ago = (days: number) => new Date(now - days * DAY).toISOString()
  const last = { google: ago(0.5), checks: {} }
  const from = (days: number) => ({ from: 'A source', at: ago(days) })
  const shuls = makeCategory({ id: 'shuls' })
  const mikvahs = makeCategory({ id: 'mikvahs', detailFields: [{ key: 'women', label: 'Women', type: 'boolean' }, { key: 'womenHours', label: 'Hours', type: 'hours', audienceKey: 'women' }] })
  const hospitals = makeCategory({ id: 'hospitals', detailFields: [{ key: 'call', label: 'Who to call', type: 'contacts' }] })
  const food = makeCategory({ id: 'food' })
  const cats = [shuls, mikvahs, hospitals, food]

  // The user, Oct 23: everything the checks read, each by the dates it left
  // on the places (boxDates.ts), and only this week's.
  it('reads off the places what each check dated this week', () => {
    const listings = [
      makeListing({ id: 's', category: 'shuls', sectionFrom: { weekday: from(0.5), contact: from(0.5) } }),
      makeListing({ id: 'm', category: 'mikvahs', sectionFrom: { women: from(1) } }),
      makeListing({ id: 'h', category: 'hospitals', sectionFrom: { call: from(9) } }),
      makeListing({ id: 'k', category: 'food', sectionFrom: { kosher: from(2) }, itemMenu: { dishes: { Kugel: ago(3) } } }),
    ]
    expect(sourcesRead(lastChecks(listings, cats), [], now).checks).toEqual(['times', 'mikvah', 'kosher', 'menus'])
  })

  it('keeps the newest date of each check and of Google, from places in a category the guide shows', () => {
    const listings = [
      makeListing({ id: 'a', category: 'shuls', googleSyncedAt: ago(9), sectionFrom: { weekday: from(9) } }),
      makeListing({ id: 'b', category: 'shuls', googleSyncedAt: ago(2), sectionFrom: { shabbos: from(3) } }),
      makeListing({ id: 'c', category: 'hidden', googleSyncedAt: ago(0.1), sectionFrom: { weekday: from(0.1) } }),
    ]
    expect(lastChecks(listings, cats)).toEqual({ google: ago(2), checks: { times: ago(3) } })
    expect(lastChecks([], cats)).toEqual({ google: null, checks: {} })
  })

  it('names everything checked, no source, then Google', () => {
    const read = sourcesRead({ ...last, checks: { times: ago(1), mikvah: ago(1), kosher: ago(1), menus: ago(1), hospitals: ago(1) } }, [ago(0.01), null], now)
    expect(read).toEqual({ google: true, checks: ['times', 'mikvah', 'kosher', 'menus', 'hospitals', 'eruv'] })
    expect(sourcesSentence(read)).toBe('Minyan times, mikvah hours, kosher certifications, menus, hospitals and eruv status. Places on Google Maps are checked against Google.')
  })

  it('a check that stopped over a week ago claims nothing', () => {
    const read = sourcesRead({ ...last, checks: { kosher: ago(8) } }, [null, ago(8)], now)
    expect(read).toEqual({ google: true, checks: [] })
    expect(sourcesSentence(read)).toBe('Places on Google Maps are checked against Google.')
  })

  // The user, Oct 23: the sheet said "Menus and eruv status" while every
  // shul's and mikvah's page, Refuah and both kosher lists were read each
  // morning. A read that found a difference dates no box, so the checks
  // that ran say it themselves.
  it('names a check that read its pages this week, though it dated no box', () => {
    const ran = [
      { kind: 'times' as const, at: ago(0.2) },
      { kind: 'mikvah' as const, at: ago(1) },
      { kind: 'hospitals' as const, at: ago(0.2) },
      { kind: 'kosher' as const, at: ago(6) },
      { kind: 'eruv' as const, at: ago(9) },
    ]
    const read = sourcesRead({ ...last, checks: { menus: ago(1) } }, [], now, ran)
    expect(read.checks).toEqual(['times', 'mikvah', 'kosher', 'menus', 'hospitals'])
    expect(sourcesSentence(read)).toBe('Minyan times, mikvah hours, kosher certifications, menus and hospitals. Places on Google Maps are checked against Google.')
  })

  it('without Google, just what was checked', () => {
    expect(sourcesSentence({ google: false, checks: ['kosher'] })).toBe('Kosher certifications.')
    expect(sourcesSentence({ google: false, checks: ['times', 'eruv'] })).toBe('Minyan times and eruv status.')
  })

  it('nothing read at all: no sentence, and Google only when it checked this week', () => {
    expect(sourcesRead({ google: ago(12), checks: {} }, [], now).google).toBe(false)
    expect(sourcesRead({ google: null, checks: {} }, [], now).google).toBe(false)
    expect(sourcesSentence({ google: false, checks: [] })).toBeNull()
  })

  // A phone a few minutes slow sees a check made just now as still to come.
  it('a check a few minutes ahead of the phone’s clock still counts; a day ahead doesn’t', () => {
    expect(sourcesRead(last, [new Date(now + 3 * 60_000).toISOString()], now).checks).toEqual(['eruv'])
    expect(sourcesRead(last, [new Date(now + DAY).toISOString()], now).checks).toEqual([])
  })
})
