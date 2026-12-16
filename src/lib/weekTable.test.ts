import { describe, expect, it } from 'vitest'
import type { Minyan } from './davening'
import { clockMinutes, noteText, ruleLinesToday, shabbosList, timeText, weekdayTable, weekGrid } from './weekTable'

let n = 0
const m = (over: Partial<Minyan>): Minyan => ({ id: `m${n++}`, tefillah: 'shacharis', days: [], time: '', ...over })
const sunset = (offsetMinutes: number, over: Partial<Minyan> = {}): Partial<Minyan> => ({ anchor: 'sunset', offsetMinutes, time: `${Math.abs(offsetMinutes)} min before Sunset`, ...over })

// Production's times, Oct 6.
const lowerMerion = [
  m({ days: ['sun'], time: '7:30am' }),
  m({ days: ['sun'], time: '8:30am' }),
  m({ days: ['mon', 'thu'], time: '6:45am' }),
  m({ days: ['tue', 'wed', 'fri'], time: '7:00am' }),
  m({ days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '8:00am' }),
  m({ tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], ...sunset(-10) }),
]
const mekor = [
  m({ days: ['sat'], time: '9:15am' }),
  m({ tefillah: 'mincha_maariv', days: ['sat'], ...sunset(-30) }),
  m({ tefillah: 'mincha', days: ['sat'], time: '12:20pm', season: 'winter', notes: 'following Kiddush' }),
  m({ tefillah: 'mincha_maariv', days: ['fri'], anchor: 'candle_lighting', offsetMinutes: 0, notAfter: '7:00 PM', time: 'At Candle Lighting (not after 7:00 PM)' }),
  m({ days: ['sun', 'holiday'], time: '8:30am', notes: 'Followed by bagels, lox, and Torah' }),
  m({ tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '6:30pm', season: 'winter' }),
  m({ tefillah: 'mincha_maariv', days: ['sun', 'wed', 'mon', 'tue', 'thu'], ...sunset(-15), season: 'summer' }),
  m({ days: ['mon', 'thu', 'rosh_chodesh'], time: '6:45am' }),
  m({ days: ['tue', 'wed', 'fri'], time: '6:55am' }),
]

describe('the usual weekday times, as one table', () => {
  it('puts days with the same times on one row, so nobody works out overlapping lists (Lower Merion)', () => {
    const t = weekdayTable(lowerMerion, 'summer')!
    expect(t.columns).toEqual(['shacharis', 'mincha_maariv'])
    expect(t.rows.map((r) => [r.label, ...r.cells])).toEqual([
      ['Sun', '7:30, 8:30 AM', '10 min before sunset'],
      ['Mon, Thu', '6:45, 8:00 AM', '10 min before sunset'],
      ['Tue, Wed', '7:00, 8:00 AM', '10 min before sunset'],
      ['Fri', '7:00, 8:00 AM', '—'],
    ])
    expect(t.rules.map((r) => r.text)).toEqual(['10 min before sunset'])
  })

  // Nov 18 review, item 11: the weekday box said "10 min before sunset:
  // 4:32 PM today" on Friday and Shabbos, when that Mincha isn't held.
  it('gives a rule’s time today only on a day it is used', () => {
    const t = weekdayTable(lowerMerion, 'summer')!
    const anchors = { sunsetIso: '2026-11-20T16:42:00-05:00' }
    expect(ruleLinesToday(t.rules, 'mon', anchors)).toEqual(['10 min before sunset: 4:32 PM today.'])
    expect(ruleLinesToday(t.rules, 'fri', anchors)).toEqual([])
    expect(ruleLinesToday(t.rules, 'sat', anchors)).toEqual([])
  })

  it('this season’s only, the other in one line; notes and extra days under the table (Mekor Habracha)', () => {
    const t = weekdayTable(mekor, 'summer')!
    expect(t.rows.map((r) => [r.label, ...r.cells])).toEqual([
      ['Sun', '8:30 AM', '15 min before sunset'],
      ['Mon, Thu', '6:45 AM', '15 min before sunset'],
      ['Tue, Wed', '6:55 AM', '15 min before sunset'],
      ['Fri', '6:55 AM', '—'],
    ])
    expect(t.otherSeason).toBe('In winter, Sun–Thu: Maariv 6:30 PM instead of Mincha & Maariv 15 min before sunset.')
    expect(t.notes).toEqual([
      'Sun Shacharis: followed by bagels, lox, and Torah.',
      'Shacharis 8:30 AM also on public holidays.',
      'Shacharis 6:45 AM also on Rosh Chodesh.',
    ])
    // In winter, the other way round.
    const w = weekdayTable(mekor, 'winter')!
    expect(w.columns).toEqual(['shacharis', 'maariv'])
    expect(w.otherSeason).toBe('In summer, Sun–Thu: Mincha & Maariv 15 min before sunset instead of Maariv 6:30 PM.')
  })

  // Oct 23: seasons follow the zman, not the clock change (seasonPairs.ts).
  it('a summer/winter pair goes by the zman: late October’s sunset, clocks not yet back, is winter’s', () => {
    const oct23 = { sunsetIso: '2026-10-23T18:06:00-04:00' }
    const t = weekdayTable(mekor, 'summer', oct23)!
    expect(t.columns).toEqual(['shacharis', 'maariv'])
    expect(t.otherSeason).toBe('In summer, Sun–Thu: Mincha & Maariv 15 min before sunset instead of Maariv 6:30 PM.')
    // Saturday's winter Mincha has no pair: the clock change's season.
    expect(shabbosList(mekor, 'summer', oct23)!.otherSeason).toBe('In winter, also Mincha 12:20 PM, following Kiddush.')
  })

  it('a time in words stays in words', () => {
    const t = weekdayTable([m({ tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: 'Call to Confirm' })], null)!
    expect(t.rows).toEqual([{ days: ['sun', 'mon', 'tue', 'wed', 'thu'], label: 'Sun–Thu', cells: ['Call to confirm'], parts: [[{ text: 'Call to confirm' }]] }])
  })

  // A minyan that only runs when enough sign up (Oct 16) is marked on its
  // own in its cell, its box under the table names it, and a day where it
  // runs isn't merged with one where it doesn't.
  it('keeps a sign-up minyan’s time apart, and its days apart', () => {
    const signUp = { link: 'https://chat.whatsapp.com/Aa11' }
    const t = weekdayTable(
      [
        m({ tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '8:00pm' }),
        m({ tefillah: 'maariv', days: ['mon', 'tue'], time: '9:45pm', signUp }),
      ],
      null,
    )!
    expect(t.rows.map((r) => [r.label, r.parts])).toEqual([
      ['Sun, Wed, Thu', [[{ text: '8:00 PM' }]]],
      ['Mon, Tue', [[{ text: '8:00 PM' }, { text: '9:45 PM', signUp: true }]]],
    ])
    expect(t.rows[1].cells).toEqual(['8:00 PM, 9:45 PM'])
    expect(t.signUps.map((x) => x.time)).toEqual(['9:45pm'])
  })

  it('none for a shul that only davens on Shabbos; Friday night isn’t a weekday', () => {
    expect(weekdayTable([m({ days: ['sat'], time: '10:45am' }), m({ tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00pm' })], null)).toBeNull()
  })
})

// Nov 19 (board 7e): the listing's usual weekday box, a row a day.
describe('the usual weekday table, a row a day', () => {
  it('keeps days with the same times apart, Sunday to Friday', () => {
    const t = weekdayTable(lowerMerion, 'summer', undefined, { perDay: true })!
    expect(t.rows.map((r) => [r.label, ...r.cells])).toEqual([
      ['Sun', '7:30, 8:30 AM', '10 min before sunset'],
      ['Mon', '6:45, 8:00 AM', '10 min before sunset'],
      ['Tue', '7:00, 8:00 AM', '10 min before sunset'],
      ['Wed', '7:00, 8:00 AM', '10 min before sunset'],
      ['Thu', '6:45, 8:00 AM', '10 min before sunset'],
      ['Fri', '7:00, 8:00 AM', '—'],
    ])
  })
})

// Nov 19 (board 5e): this week's weekdays, a row a date.
describe('this week’s grid', () => {
  const day = (date: string, rows: Minyan[], occasion?: string) => ({ date, rows, occasion })

  it('a row a date, a column a tefillah, times run together as the usual table does', () => {
    const g = weekGrid([
      day('2026-11-16', [m({ time: '7:00am' }), m({ time: '8:00am' }), m({ tefillah: 'maariv', time: '7:45pm' })]),
      day('2026-11-17', [m({ time: '6:45am' }), m({ time: '1:00pm' })]),
      day('2026-11-18', []),
    ])!
    expect(g.columns).toEqual(['shacharis', 'maariv'])
    expect(g.rows.map((r) => [r.date, ...r.cells.map((c) => c.map((x) => x.text).join(', '))])).toEqual([
      ['2026-11-16', '7:00, 8:00 AM', '7:45 PM'],
      ['2026-11-17', '6:45 AM, 1:00 PM', ''],
    ])
  })

  // The user, Nov 23, on Rodeph Shalom's week: one Thursday Shacharis and
  // five rows of dashes. Only the days with a minyan.
  it('a day with no minyan has no row', () => {
    const g = weekGrid([day('2026-11-22', []), day('2026-11-23', []), day('2026-11-26', [m({ time: '8:10am' })], 'Thanksgiving'), day('2026-11-27', [])])!
    expect(g.rows.map((r) => r.date)).toEqual(['2026-11-26'])
  })

  it('marks a note once, however many days carry it, and keeps a day’s name', () => {
    const g = weekGrid([
      day('2026-11-26', [m({ time: '8:00am', notes: 'Followed by breakfast' })], 'Thanksgiving'),
      day('2026-11-27', [m({ time: '8:00am', notes: 'followed by breakfast' }), m({ time: '9:00am' })]),
    ])!
    expect(g.rows[0].occasion).toBe('Thanksgiving')
    expect(g.rows[1].cells[0]).toEqual([{ text: '8:00 AM', mark: '†' }, { text: '9:00 AM' }])
    expect(g.notes).toEqual([{ mark: '†', text: 'Followed by breakfast' }])
  })

  it('a sign-up time keeps its own AM or PM, to carry its mark', () => {
    const g = weekGrid([day('2026-11-16', [m({ time: '7:00am', signUp: { link: 'https://chat.whatsapp.com/x' } }), m({ time: '8:00am' })])])!
    expect(g.rows[0].cells[0]).toEqual([{ text: '7:00 AM', signUp: true }, { text: '8:00 AM' }])
  })

  it('nothing at all: no grid', () => {
    expect(weekGrid([day('2026-11-16', [])])).toBeNull()
  })
})

describe('the usual Shabbos times, in the order Shabbos happens', () => {
  it('Friday night, Shabbos morning, afternoon; rules as rules; this season’s, the other one line (Mekor Habracha)', () => {
    const s = shabbosList(mekor, 'summer')!
    expect(s.lines.map((l) => [l.part, l.tefillah, l.when])).toEqual([
      ['friday', 'mincha_maariv', 'at candle lighting, never after 7:00 PM'],
      ['morning', 'shacharis', '9:15 AM'],
      ['afternoon', 'mincha_maariv', '30 min before sunset'],
    ])
    expect(s.otherSeason).toBe('In winter, also Mincha 12:20 PM, following Kiddush.')
  })

  // The user, Oct 23: "In summer, also Mincha 7 PM" under Sons of Israel's
  // winter Friday didn't say which Mincha, and it isn't as well: it's
  // instead of the winter one.
  it('a summer/winter pair says which minyan, and that it’s instead of the other (Sons of Israel)', () => {
    const sonsOfIsrael = [
      m({ tefillah: 'mincha', days: ['fri'], anchor: 'candle_lighting', offsetMinutes: -5, time: '5 min before Candle Lighting', season: 'winter' }),
      m({ tefillah: 'mincha', days: ['fri'], time: '7:00pm', season: 'summer' }),
      m({ tefillah: 'mincha', days: ['sat'], time: '1:00pm', season: 'summer' }),
    ]
    const s = shabbosList(sonsOfIsrael, 'winter')!
    expect(s.lines.map((l) => l.when)).toEqual(['5 min before candle lighting'])
    expect(s.otherSeason).toBe('In summer, Friday: Mincha 7:00 PM instead of 5 min before candle lighting; also Mincha 1:00 PM.')
    expect(shabbosList(sonsOfIsrael, 'summer')!.otherSeason).toBe('In winter, Friday: Mincha 5 min before candle lighting instead of 7:00 PM.')
  })

  it('Friday’s Shacharis stays with the weekdays; Motzei Shabbos is its own part', () => {
    const s = shabbosList([m({ days: ['fri', 'sat'], time: '7:00am' }), m({ tefillah: 'maariv', days: ['sat'], anchor: 'havdalah', offsetMinutes: 0, time: 'At Havdalah' })], null)!
    expect(s.lines.map((l) => [l.part, l.when])).toEqual([
      ['morning', '7:00 AM'],
      ['motzei', 'at havdalah'],
    ])
  })

  it('Yom Tov times aren’t the usual Shabbos’s: the dated Yom Tov schedule has them (Oct 10)', () => {
    const s = shabbosList([m({ days: ['sat', 'yom_tov'], time: '9:00am' }), m({ tefillah: 'mincha', days: ['yom_tov'], time: '6:30pm' })], null)!
    expect(s.lines.map((l) => [l.part, l.tefillah, l.when])).toEqual([['morning', 'shacharis', '9:00 AM']])
  })

  it('"Ends at" notes read "Until" (Rodeph Shalom)', () => {
    const s = shabbosList([m({ days: ['sat'], time: '10:45am', notes: 'Ends at 12:15pm' }), m({ tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00pm', notes: 'Ends at 7:30pm ' })], null)!
    expect(s.lines.map((l) => [l.part, l.when, l.note])).toEqual([
      ['friday', '6:00 PM', 'Until 7:30 PM'],
      ['morning', '10:45 AM', 'Until 12:15 PM'],
    ])
  })

  it('none when there are no Shabbos times (Lower Merion)', () => {
    expect(shabbosList(lowerMerion, 'summer')).toBeNull()
  })
})

describe('times written one way', () => {
  it('reads the ways people type a time', () => {
    expect(['7:15am', '7:15 AM', '19:30', '7 am', '12:20pm', '12am'].map(clockMinutes)).toEqual([435, 435, 1170, 420, 740, 0])
    expect(clockMinutes('Call to Confirm')).toBeNull()
    expect(clockMinutes('7')).toBeNull()
  })
  it('a zman rule with its bounds', () => {
    expect(timeText({ time: '', anchor: 'candle_lighting', offsetMinutes: 0, notBefore: '5:00 PM', notAfter: '7:00 PM' })).toBe('at candle lighting, between 5:00 PM and 7:00 PM')
    expect(timeText({ time: '', anchor: 'sunset', offsetMinutes: 20 })).toBe('20 min after sunset')
  })
  it('notes', () => {
    expect(noteText('Ends at 9:15am')).toBe('Until 9:15 AM')
    expect(noteText(' zoom ')).toBe('Zoom')
    expect(noteText('')).toBeNull()
  })
})

// The user, Nov 23: a 9pm Maariv was shown before Mincha/Maariv. The
// evening goes in the order of the day.
describe('Mincha/Maariv between Mincha and a later Maariv', () => {
  it('in the weekday table’s columns', () => {
    const t = weekdayTable([m({ tefillah: 'maariv', days: ['mon'], time: '9:00pm' }), m({ tefillah: 'mincha_maariv', days: ['mon'], time: '4:30pm' }), m({ tefillah: 'mincha', days: ['mon'], time: '1:30pm' })], null)
    expect(t?.columns).toEqual(['mincha', 'mincha_maariv', 'maariv'])
  })
})
