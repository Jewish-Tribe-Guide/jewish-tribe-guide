import { describe, expect, it } from 'vitest'
import type { Minyan } from './davening'
import type { SpecialSchedule } from './schedules'
import { boxPill, changeCount, daysHeading, groupedRows, joinClocks, proposalLine, rangeText, scheduleProposal, usualProposal, weekChanges } from './timesProposal'

const rule: Pick<Minyan, 'time' | 'anchor' | 'offsetMinutes' | 'notAfter'> = { time: 'At Candle Lighting (not after 7:00 PM)', anchor: 'candle_lighting', offsetMinutes: 0, notAfter: '19:00' }
const shacharis: Minyan = { id: 's1', tefillah: 'shacharis', days: ['mon', 'thu', 'rosh_chodesh'], time: '6:45am' }
const shabbos: Minyan = { id: 's2', tefillah: 'shacharis', days: ['sat'], time: '9:15am' }
const friday: Minyan = { id: 'f1', tefillah: 'mincha_maariv', days: ['fri'], ...rule }

describe('usualProposal', () => {
  it('marks Mekor Habracha’s Friday the website’s way: 7:00 PM new for summer, the rule changed to winter only', () => {
    const proposed: Minyan[] = [
      shacharis,
      shabbos,
      { id: 'n1', tefillah: 'mincha_maariv', days: ['fri'], time: '7:00 PM', season: 'summer' },
      { id: 'f1', tefillah: 'mincha_maariv', days: ['fri'], ...rule, season: 'winter' },
    ]
    const boxes = usualProposal([shacharis, shabbos, friday], proposed)
    expect(boxes.map((b) => b.label)).toEqual(['Usual weekday times', 'Usual Shabbos times'])
    expect(boxes[0].rows).toEqual([expect.objectContaining({ status: 'same', what: 'Shacharis · Mon, Thu, Rosh Chodesh', when: '6:45 AM' })])
    const shabbosRows = boxes[1].rows.map((r) => [r.status, r.what, r.when, r.season, r.was])
    expect(shabbosRows).toEqual([
      ['new', 'Mincha & Maariv · Fri', '7:00 PM', 'Summer', undefined],
      ['changed', 'Mincha & Maariv · Fri', 'at candle lighting, never after 7:00 PM', 'Winter', { season: 'All year' }],
      ['same', 'Shacharis · Sat', '9:15 AM', null, undefined],
    ])
    expect(changeCount(boxes)).toBe(2)
    expect(proposalLine(boxes)).toBe('Mincha & Maariv · Fri: new, 7:00 PM in summer, at candle lighting, never after 7:00 PM in winter')
  })

  it('says what a changed time was, and a minyan the website no longer has', () => {
    const boxes = usualProposal([shacharis, shabbos], [{ ...shacharis, time: '7:00am' }])
    expect(boxes[0].rows).toEqual([expect.objectContaining({ status: 'changed', when: '7:00 AM', was: { when: '6:45 AM' } })])
    expect(boxes[1].rows).toEqual([expect.objectContaining({ status: 'gone', what: 'Shacharis · Sat', when: '9:15 AM' })])
    expect(proposalLine(boxes)).toBe('Shacharis · Mon, Thu, Rosh Chodesh: 7:00 AM. And 1 more change')
  })

  it('reads a “Winter only” note as the season, so it isn’t a change', () => {
    const noted: Minyan = { id: 'm', tefillah: 'maariv', days: ['sun'], time: '6:30pm', notes: 'Winter only' }
    const boxes = usualProposal([noted], [{ ...noted, notes: undefined, season: 'winter' }])
    expect(boxes[0].rows).toEqual([expect.objectContaining({ status: 'same', season: 'Winter', note: null })])
    expect(proposalLine(boxes)).toBeNull()
  })

  it('shows a sign-up change, so it’s never approved blind', () => {
    const boxes = usualProposal([shacharis], [{ ...shacharis, signUp: { link: 'chat.whatsapp.com/x' } }])
    expect(boxes[0].rows[0]).toMatchObject({ status: 'changed', note: 'Sign-up: chat.whatsapp.com/x', was: { note: 'No note' } })
  })

  it('shows a join link change, so it’s never approved blind (Oct 22)', () => {
    const boxes = usualProposal([shacharis], [{ ...shacharis, joinLink: 'https://upenn.zoom.us/j/97084263584' }])
    expect(boxes[0].rows[0]).toMatchObject({ status: 'changed', note: 'Online: upenn.zoom.us/j/97084263584', was: { note: 'No note' } })
  })
})

describe('scheduleProposal', () => {
  const week: SpecialSchedule = {
    id: 'w',
    name: 'Times for Oct 19 – Oct 25',
    from: '2026-10-19',
    to: '2026-10-25',
    mode: 'replace',
    kind: 'week',
    postedBy: 'website',
    minyanim: [
      { id: 'a', tefillah: 'shacharis', on: ['2026-10-24'], time: '9:00am' },
      { id: 'b', tefillah: 'mincha', on: ['2026-10-24'], time: '5:45pm' },
      { id: 'c', tefillah: 'mincha_maariv', on: ['2026-10-23'], time: '6:00pm', notes: 'with Kabbalas Shabbos' },
    ],
  }

  it('proposes a posted week on its own dates, beside the usual time it differs from', () => {
    const { weeks, gone } = scheduleProposal([], [week], [shabbos])
    expect(gone).toEqual([])
    expect(weeks).toEqual([
      {
        title: 'This week’s schedule, Oct 19 – Oct 25',
        range: 'Oct 19–25',
        isWeek: true,
        none: false,
        days: [
          { label: 'Fri, Oct 23', rows: [{ what: 'Mincha & Maariv', when: '6:00 PM', note: 'With Kabbalas Shabbos', usually: null }] },
          {
            label: 'Shabbos, Oct 24',
            rows: [
              { what: 'Shacharis', when: '9:00 AM', note: null, usually: '9:15 AM' },
              { what: 'Mincha', when: '5:45 PM', note: null, usually: null },
            ],
          },
        ],
      },
    ])
  })

  it('says a time’s join link, read off the calendar (Oct 22)', () => {
    const linked = { ...week, minyanim: [{ id: 't', tefillah: 'shacharis' as const, on: ['2026-10-22'], time: '8:10am', joinLink: 'https://upenn.zoom.us/j/97084263584' }] }
    expect(scheduleProposal([], [linked], []).weeks[0].days[0].rows[0]).toMatchObject({ what: 'Shacharis', note: 'Online: upenn.zoom.us/j/97084263584' })
  })

  // Mekor's newsletter, Oct 23: "held when there is sufficient interest".
  it('says a time is sign-up, and its group, so it’s never approved blind', () => {
    const signedUp = { ...week, minyanim: [{ id: 't', tefillah: 'maariv' as const, on: ['2026-10-22'], time: '5:45pm', signUp: { link: 'https://chat.whatsapp.com/Mekor' } }] }
    expect(scheduleProposal([], [signedUp], []).weeks[0].days[0].rows[0]).toMatchObject({ what: 'Maariv', note: 'Sign-up: chat.whatsapp.com/Mekor' })
  })

  // Oct 23: their calendar read, and nothing in it that week.
  it('says a whole week with nothing in it is no minyan', () => {
    const [w] = scheduleProposal([], [{ ...week, whole: true, minyanim: [] }], []).weeks
    expect(w).toMatchObject({ none: true, days: [], range: 'Oct 19–25' })
    expect(scheduleProposal([], [{ ...week, whole: true }], []).weeks[0].none).toBe(false)
  })

  // Dec 30, Lower Merion's calendar turning to January: the page was read
  // again and its weeks made anew, with new ids. The card's note said
  // "Posted" for a week that said what it had, and "Taken off: Times for
  // Dec 27 – Jan 2" and "… Jan 3 – Jan 9" for the two the new ones
  // replaced, though approving took nothing off. Made-up times here.
  describe('a page read again, its weeks made anew', () => {
    const shabbos1: SpecialSchedule = { id: 'old-s1', name: 'Times for Dec 27 – Jan 2', from: '2027-01-01', to: '2027-01-02', mode: 'replace', kind: 'week', whole: true, parts: ['shabbos'], postedAt: '2026-12-25T07:01:00Z', minyanim: [{ id: 'a', tefillah: 'shacharis', on: ['2027-01-02'], time: '9:00am' }] }
    const sunday: SpecialSchedule = { id: 'old-w2', name: 'Times for Jan 3 – Jan 9', from: '2027-01-03', to: '2027-01-03', mode: 'replace', kind: 'week', whole: true, parts: ['weekdays'], postedAt: '2026-12-25T07:01:00Z', minyanim: [{ id: 'b', tefillah: 'shacharis', on: ['2027-01-03'], time: '8:00am' }] }
    const again = { ...shabbos1, id: 'new-s1', postedAt: '2026-12-30T07:00:00Z', minyanim: [{ ...shabbos1.minyanim[0], id: 'a2' }] }
    const longer = { ...sunday, id: 'new-w2', to: '2027-01-08', postedAt: '2026-12-30T07:00:00Z', minyanim: [{ ...sunday.minyanim[0], id: 'b2' }] }
    const shabbos2: SpecialSchedule = { id: 'new-s2', name: 'Times for Jan 3 – Jan 9', from: '2027-01-08', to: '2027-01-09', mode: 'replace', kind: 'week', whole: true, parts: ['shabbos'], postedAt: '2026-12-30T07:00:00Z', minyanim: [{ id: 'c', tefillah: 'shacharis', on: ['2027-01-09'], time: '9:00am' }] }

    it('a week that says what it said isn’t posted again, and one a new week stands in for isn’t taken off', () => {
      const { weeks, gone } = scheduleProposal([shabbos1, sunday], [again, longer, shabbos2], [])
      expect(gone).toEqual([])
      // The week whose days changed, and the new Shabbos: not the one read the same.
      expect(weeks.map((w) => w.title)).toEqual(['This week’s schedule, Jan 3 – Jan 8', 'This week’s schedule, Jan 8 – Jan 9'])
    })

    it('a week with nothing proposed on its days is taken off; so is a weekday part when only a Shabbos part stands on its last day', () => {
      expect(scheduleProposal([shabbos1, sunday], [again], []).gone).toEqual(['Times for Jan 3 – Jan 9'])
      const weekdays: SpecialSchedule = { ...sunday, id: 'old-w1', name: 'Times for Dec 27 – Jan 2', from: '2026-12-27', to: '2027-01-01' }
      expect(scheduleProposal([weekdays], [again], []).gone).toEqual(['Times for Dec 27 – Jan 2'])
    })
  })

  it('leaves out a schedule the listing has already, and names one it takes off', () => {
    const old = { ...week, id: 'old', name: 'Sukkos', kind: undefined }
    expect(scheduleProposal([week, old], [week], [])).toEqual({ weeks: [], gone: ['Sukkos'] })
  })
})

// The drawing (B3vwpSiqwdK833s9VAVHBc): rows under the days they're on,
// Shabbos as Friday night and Shabbos day, one line per tefillah with its
// times joined ("6:45 and 8:15 AM"), and days with the same times as one.
describe('as the drawing groups it', () => {
  it('names days the way a shul’s schedule does', () => {
    expect(daysHeading(['mon', 'tue', 'wed', 'thu', 'fri'])).toBe('Monday to Friday')
    expect(daysHeading(['sun'])).toBe('Sunday')
    expect(daysHeading(['sun', 'wed'])).toBe('Sunday and Wednesday')
    expect(daysHeading(['mon', 'thu', 'rosh_chodesh'])).toBe('Monday, Thursday and Rosh Chodesh')
  })

  it('joins a tefillah’s times when they share AM or PM, and not otherwise', () => {
    expect(joinClocks(['6:45 AM', '8:15 AM'])).toBe('6:45 and 8:15 AM')
    expect(joinClocks(['7:00 AM', '8:00 AM', '9:00 AM'])).toBe('7:00, 8:00 and 9:00 AM')
    expect(joinClocks(['11:30 AM', '1:00 PM'])).toBeNull()
    expect(joinClocks(['8:00 AM', '15 min before sunset'])).toBeNull()
  })

  it('a box’s pill counts what changes, by kind when there is one kind', () => {
    expect(boxPill([{ status: 'new' }, { status: 'new' }, { status: 'same' }])).toBe('2 new')
    expect(boxPill([{ status: 'changed' }])).toBe('1 changed')
    expect(boxPill([{ status: 'gone' }])).toBe('1 taken off')
    expect(boxPill([{ status: 'new' }, { status: 'gone' }])).toBe('2 updates')
    expect(boxPill([{ status: 'same' }])).toBeNull()
  })

  it('says a week as its dates', () => {
    expect(rangeText('2026-10-21', '2026-10-24')).toBe('Oct 21–24')
    expect(rangeText('2026-10-30', '2026-11-01')).toBe('Oct 30–Nov 1')
    expect(rangeText('2026-10-25', '2026-10-25')).toBe('Oct 25')
  })

  it('usual times: grouped by their days, a tefillah’s same times on one line, a new one kept apart', () => {
    const usual: Minyan[] = [
      { id: 'a', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '6:45am' },
      { id: 'b', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '8:15am' },
      { id: 'c', tefillah: 'shacharis', days: ['sun'], time: '7:00am' },
      { id: 'd', tefillah: 'mincha_maariv', days: ['fri'], time: '7:00pm' },
      { id: 'e', tefillah: 'shacharis', days: ['sat'], time: '9:00am' },
    ]
    const proposed = [...usual, { id: 'f', tefillah: 'shacharis', days: ['sat'], time: '8:00am' } as Minyan]
    const [weekday, shabbos] = usualProposal(usual, proposed)
    expect(groupedRows(weekday.rows).map((g) => [g.label, g.rows.map((r) => `${r.tefillah} ${r.when}`)])).toEqual([
      ['Sunday', ['Shacharis 7:00 AM']],
      ['Monday to Friday', ['Shacharis 6:45 and 8:15 AM']],
    ])
    expect(groupedRows(shabbos.rows).map((g) => [g.label, g.rows.map((r) => `${r.status} ${r.when}`)])).toEqual([
      ['Friday night', ['same 7:00 PM']],
      ['Shabbos day', ['new 8:00 AM', 'same 9:00 AM']],
    ])
  })

  it('a week: days with the same times are one heading, and a tefillah’s times one line', () => {
    const week: SpecialSchedule = {
      id: 'w',
      name: 'Times for Oct 21 – Oct 24',
      from: '2026-10-21',
      to: '2026-10-24',
      mode: 'replace',
      kind: 'week',
      minyanim: [
        { id: 'a', tefillah: 'shacharis', on: ['2026-10-21', '2026-10-22'], time: '6:45am' },
        { id: 'b', tefillah: 'shacharis', on: ['2026-10-21', '2026-10-22'], time: '8:15am' },
        { id: 'c', tefillah: 'mincha_maariv', on: ['2026-10-21', '2026-10-22'], time: '5:55pm' },
        { id: 'd', tefillah: 'shacharis', on: ['2026-10-24'], time: '9:00am' },
      ],
    }
    const [w] = scheduleProposal([], [week], []).weeks
    expect(w.range).toBe('Oct 21–24')
    expect(w.days.map((d) => [d.label, d.rows.map((r) => `${r.what} ${r.when}`)])).toEqual([
      ['Wed, Oct 21 and Thu, Oct 22', ['Shacharis 6:45 and 8:15 AM', 'Mincha & Maariv 5:55 PM']],
      ['Shabbos, Oct 24', ['Shacharis 9:00 AM']],
    ])
  })
})

// The user, Oct 27, of Sons of Israel's and the Shtiebel's weeks in Waiting
// for you: "It's only suggesting one field for this week's schedule but
// then you click edit and you see a bunch. Are those new or not?" A week
// is compared with the listing's own copy of it; one it hasn't got, with
// the usual times.
describe('weekChanges', () => {
  const minyan = (id: string, tefillah: Minyan['tefillah'], on: string, time: string) => ({ id, tefillah, on: [on], time })
  const week = (id: string, minyanim: SpecialSchedule['minyanim']): SpecialSchedule => ({ id, name: 'Times for Oct 25 – Oct 31', from: '2026-10-25', to: '2026-10-31', mode: 'replace', kind: 'week', postedBy: 'website', minyanim })

  it('a week the listing has: what’s new, changed and taken off, and how many are unchanged', () => {
    const had = week('w', [minyan('1', 'shacharis', '2026-10-26', '6:45am'), minyan('2', 'shacharis', '2026-10-26', '8:00am'), minyan('3', 'maariv', '2026-10-27', '9:00pm'), minyan('4', 'shacharis', '2026-10-27', '7:00am')])
    const read = week('w', [minyan('1', 'shacharis', '2026-10-26', '6:45am'), minyan('2', 'shacharis', '2026-10-26', '8:15am'), minyan('4', 'shacharis', '2026-10-27', '7:00am'), minyan('5', 'mincha', '2026-10-27', '5:45pm')])
    expect(weekChanges([had], [read])).toEqual({
      weeks: [
        {
          title: 'This week’s schedule, Oct 25 – Oct 31',
          had: 4,
          total: 4,
          same: 2,
          none: false,
          // The whole week, each as it is or what changes (the user, Oct
          // 27: "the whole schedule with the new ones highlighted").
          rows: [
            { what: 'Shacharis', day: 'Mon, Oct 26', when: '6:45 AM', note: null, status: 'same', was: null, says: null, struck: [] },
            { what: 'Shacharis', day: 'Mon, Oct 26', when: '8:15 AM', note: null, status: 'changed', was: '8:00 AM', says: null, struck: [] },
            { what: 'Shacharis', day: 'Tue, Oct 27', when: '7:00 AM', note: null, status: 'same', was: null, says: null, struck: [] },
            { what: 'Mincha', day: 'Tue, Oct 27', when: '5:45 PM', note: null, status: 'new', was: null, says: null, struck: [] },
            { what: 'Maariv', day: 'Tue, Oct 27', when: 'Taken off', note: null, status: 'gone', was: '9:00 PM', says: null, struck: [] },
          ],
        },
      ],
      gone: [],
    })
  })

  // The user, Oct 27, of Sons of Israel's: "nothing matched!! It only
  // matched usual. This is a different schedule." Not compared with the
  // usual times: every minyan in it is new to the listing.
  it('a week it hasn’t got, or has with nothing in it: the whole week, all new', () => {
    const read = week('w', [minyan('1', 'shacharis', '2026-10-26', '6:45am'), minyan('2', 'shacharis', '2026-10-27', '7:00am'), minyan('3', 'mincha', '2026-10-27', '5:45pm')])
    const rows = [
      { what: 'Shacharis', day: 'Mon, Oct 26', when: '6:45 AM', note: null, status: 'new', was: null, says: null, struck: [] },
      { what: 'Shacharis', day: 'Tue, Oct 27', when: '7:00 AM', note: null, status: 'new', was: null, says: null, struck: [] },
      { what: 'Mincha', day: 'Tue, Oct 27', when: '5:45 PM', note: null, status: 'new', was: null, says: null, struck: [] },
    ]
    expect(weekChanges([], [read]).weeks).toEqual([{ title: 'This week’s schedule, Oct 25 – Oct 31', had: null, total: 3, same: 0, none: false, rows }])
    // The Shtiebel's, Oct 27: the listing had the week, empty.
    expect(weekChanges([week('w', [])], [read]).weeks[0]).toMatchObject({ had: 0, total: 3, rows })
  })

  it('a week it has under another id is the same week', () => {
    const had = week('old', [minyan('1', 'shacharis', '2026-10-26', '6:45am')])
    const read = week('new', [minyan('1', 'shacharis', '2026-10-26', '7:00am')])
    expect(weekChanges([had], [read])).toMatchObject({ weeks: [{ had: 1, rows: [{ status: 'changed', when: '7:00 AM', was: '6:45 AM' }] }], gone: [] })
    // Nothing changed in it: no week to show.
    expect(weekChanges([had], [week('new', had.minyanim)]).weeks).toEqual([])
  })

  // Nov 25, Lower Merion: the listing's one week, Nov 22 – 28, read again
  // and filed as its two parts, weekdays and Shabbos. Neither half has the
  // old week's dates, so To do showed each half all new.
  it('a week filed in parts is compared with the listing’s copy of those days', () => {
    const span = (id: string, from: string, to: string, minyanim: SpecialSchedule['minyanim'], parts?: SpecialSchedule['parts']): SpecialSchedule => ({ ...week(id, minyanim), from, to, ...(parts ? { parts } : {}) })
    const had = span('old', '2026-11-22', '2026-11-28', [
      minyan('1', 'shacharis', '2026-11-23', '7:00am'),
      minyan('2', 'shacharis', '2026-11-27', '7:00am'),
      minyan('3', 'mincha', '2026-11-27', '4:20pm'),
      minyan('4', 'shacharis', '2026-11-28', '9:00am'),
    ])
    const weekdays = span('wd', '2026-11-22', '2026-11-27', [minyan('1', 'shacharis', '2026-11-23', '7:00am'), minyan('2', 'shacharis', '2026-11-27', '7:00am')], ['weekdays'])
    const shabbos = span('sh', '2026-11-27', '2026-11-28', [minyan('3', 'mincha', '2026-11-27', '4:20pm'), minyan('4', 'shacharis', '2026-11-28', '9:00am')], ['shabbos'])
    expect(weekChanges([had], [weekdays, shabbos])).toEqual({ weeks: [], gone: [] })
    // One change in the Shabbos half: that, and nothing of the weekdays'
    // Friday Shacharis taken off.
    const later = { ...shabbos, minyanim: [shabbos.minyanim[0], minyan('4', 'shacharis', '2026-11-28', '9:15am')] }
    const { weeks } = weekChanges([had], [weekdays, later])
    expect(weeks).toHaveLength(1)
    expect(weeks[0]).toMatchObject({ had: 2, same: 1 })
    expect(weeks[0].rows.map((r) => [r.what, r.status, r.when, r.was])).toEqual([
      ['Mincha', 'same', '4:20 PM', null],
      ['Shacharis', 'changed', '9:15 AM', '9:00 AM'],
    ])
  })

  // Lower Merion's as filed on Nov 25: each part on the old week's own
  // dates, so it matched that week, and every day of the other part
  // showed as taken off.
  it('a part on the week’s own dates is compared with that part of it', () => {
    const had = { ...week('old', [minyan('1', 'shacharis', '2026-10-26', '7:00am'), minyan('2', 'shacharis', '2026-10-30', '7:00am'), minyan('3', 'kabbalas_shabbos', '2026-10-30', '5:30pm'), minyan('4', 'shacharis', '2026-10-31', '9:00am')]) }
    const shabbos = { ...week('sh', [minyan('3', 'kabbalas_shabbos', '2026-10-30', '5:30pm'), minyan('4', 'shacharis', '2026-10-31', '9:15am')]), parts: ['shabbos' as const] }
    const { weeks } = weekChanges([had], [shabbos])
    expect(weeks[0].rows.map((r) => [r.what, r.status])).toEqual([
      ['Kabbalas Shabbos', 'same'],
      ['Shacharis', 'changed'],
    ])
  })

  it('a minyan whose sign-up or link changes is changed, saying so', () => {
    const had = week('w', [minyan('1', 'shacharis', '2026-10-26', '7:15am')])
    const read = week('w', [{ ...minyan('1', 'shacharis', '2026-10-26', '7:15am'), signUp: { link: 'https://chat.whatsapp.com/MI' } }])
    expect(weekChanges([had], [read]).weeks[0].rows).toEqual([{ what: 'Shacharis', day: 'Mon, Oct 26', when: '7:15 AM', note: 'Sign-up: chat.whatsapp.com/MI', status: 'changed', was: null, says: 'Sign-up added', struck: [] }])
  })

  // The user, Nov 5: "Either just mark the note as new and we don't need
  // to show the same time as old" — one line, clear that it's the note.
  it('a minyan whose note alone changes says so, and never shows its same time as old', () => {
    const had = week('w', [minyan('1', 'kabbalas_shabbos', '2026-10-30', '6:00pm'), { ...minyan('2', 'shacharis', '2026-10-31', '9:00am'), notes: 'In the sanctuary' }, { ...minyan('3', 'mincha', '2026-10-31', '1:00pm'), notes: 'After kiddush' }])
    const read = week('w', [
      // Paired by its time, not by order: the 5:30 PM one is new.
      minyan('9', 'kabbalas_shabbos', '2026-10-30', '5:30pm'),
      { ...minyan('1', 'kabbalas_shabbos', '2026-10-30', '6:00pm'), notes: 'Online only, on Zoom' },
      { ...minyan('2', 'shacharis', '2026-10-31', '9:00am'), notes: 'In the chapel' },
      minyan('3', 'mincha', '2026-10-31', '1:00pm'),
    ])
    const rows = weekChanges([had], [read]).weeks[0].rows
    expect(rows.map(({ when, note, status, was, says, struck }) => ({ when, note, status, was, says, struck }))).toEqual([
      { when: '5:30 PM', note: null, status: 'new', was: null, says: null, struck: [] },
      { when: '6:00 PM', note: 'Online only, on Zoom', status: 'changed', was: null, says: 'Note added', struck: [] },
      { when: '9:00 AM', note: 'In the chapel', status: 'changed', was: null, says: 'Note changed', struck: ['In the sanctuary'] },
      { when: '1:00 PM', note: null, status: 'changed', was: null, says: 'Note taken off', struck: ['After kiddush'] },
    ])
  })

  it('a minyan whose time changes shows the old time, and its note only when that changes too', () => {
    const had = week('w', [{ ...minyan('1', 'shacharis', '2026-10-26', '7:00am'), notes: 'Upstairs' }])
    const read = week('w', [{ ...minyan('1', 'shacharis', '2026-10-26', '7:15am'), notes: 'Upstairs' }])
    expect(weekChanges([had], [read]).weeks[0].rows).toMatchObject([{ when: '7:15 AM', note: 'Upstairs', was: '7:00 AM', says: null, struck: [] }])
  })
})
