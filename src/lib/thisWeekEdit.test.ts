import { describe, expect, it } from 'vitest'
import type { Minyan } from './davening'
import { withSchedules, type SpecialSchedule } from './schedules'
import { editWeek, isNoMinyan, weekAfter, weekDiffers, weekPostFor, weekRowsFor, weekTitle, withNoMinyan, withWeekTimes } from './thisWeekEdit'

// The Little Shul (the user, Oct 23): Edit listing adds this week's
// schedule, or that there's no minyan this week.
const WEEK = { from: '2026-10-25', to: '2026-10-31' }
const NOW = '2026-10-25T15:00:00.000Z'
const usual: Minyan[] = [
  { id: 's', tefillah: 'shacharis', days: ['sat'], time: '10:00am' },
  { id: 'm', tefillah: 'mincha', days: ['sun', 'mon', 'fri'], time: '6:00pm' },
]

describe('which week', () => {
  it('Sunday to Shabbos around today', () => {
    expect(editWeek('2026-10-28', false)).toEqual(WEEK)
    expect(editWeek('2026-10-25', false)).toEqual(WEEK)
    expect(editWeek('2026-10-31', false)).toEqual(WEEK)
  })

  it('the week ahead once Shabbos is over', () => {
    expect(editWeek('2026-10-24', true)).toEqual(WEEK)
  })

  it('a new week goes by its dates', () => {
    expect(weekTitle(WEEK)).toBe('Times for Oct 25 – Oct 31')
  })
})

// The user, Oct 31: "we keep pulling in minyan times from usual to this week
// and vice versa". Mekor's post ran Oct 23 – Oct 31, with the 9:15 of Oct 24.
const OPTS = { id: 'new', now: NOW }
const straddling: SpecialSchedule = {
  id: 'mekor',
  name: 'Times for Oct 23 – Oct 30',
  from: '2026-10-23',
  to: '2026-10-31',
  mode: 'replace',
  kind: 'week',
  minyanim: [
    { id: 'last', tefillah: 'shacharis', on: ['2026-10-24'], time: '9:15am' },
    { id: 'this', tefillah: 'mincha_maariv', on: ['2026-10-26', '2026-10-27'], time: '4:45pm' },
  ],
}

describe('the rows a week shows', () => {
  it('nothing posted is empty: the usual times aren’t in it', () => {
    expect(weekRowsFor([], WEEK)).toEqual([])
  })

  it('only the times dated in the week', () => {
    expect(weekRowsFor([straddling], WEEK)).toEqual([{ id: 'this', tefillah: 'mincha_maariv', days: ['mon', 'tue'], time: '4:45pm' }])
  })

  // Mekor, Nov 10: a person's "Times for Nov 8 – Nov 13" and the website's
  // "Times for Nov 14" both in the week; its Edit listed only the first, so
  // Shabbos's 9:15 PM couldn't be found to change.
  const person: SpecialSchedule = { id: 'p', name: 'Times for Nov 8 – Nov 13', from: '2026-11-08', to: '2026-11-13', mode: 'replace', kind: 'week', minyanim: [{ id: 'mm', tefillah: 'mincha_maariv', on: ['2026-11-13'], time: '7:00pm' }] }
  const site: SpecialSchedule = { id: 'w', name: 'Times for Nov 14', from: '2026-11-14', to: '2026-11-14', mode: 'replace', kind: 'week', postedBy: 'website', minyanim: [{ id: 'sh', tefillah: 'shacharis', on: ['2026-11-14'], time: '9:15pm' }] }
  const NOV = { from: '2026-11-08', to: '2026-11-14' }

  it('every post covering the week, each on the days the box shows it from', () => {
    expect(weekRowsFor([person, site], NOV).map((m) => [m.id, m.days])).toEqual([['mm', ['fri']], ['sh', ['sat']]])
  })

  it('a change goes in the one post; the other gives its days up', () => {
    const rows = weekRowsFor([person, site], NOV).map((m) => (m.id === 'sh' ? { ...m, time: '9:15am' } : m))
    const got = withWeekTimes([person, site], [person, site], NOV, rows, OPTS)
    expect(got.map((s) => s.id)).toEqual(['p'])
    expect(weekRowsFor(got, NOV).map((m) => [m.tefillah, m.time, m.days])).toEqual([['mincha_maariv', '7:00pm', ['fri']], ['shacharis', '9:15am', ['sat']]])
  })

  it('opening it and sending nothing changes nothing', () => {
    expect(withWeekTimes([person, site], [person, site], NOV, weekRowsFor([person, site], NOV), OPTS)).toEqual([person, site])
  })

  it('the week after is the next Sunday to Shabbos', () => {
    expect(weekAfter(WEEK)).toEqual({ from: '2026-11-01', to: '2026-11-07' })
  })

  it('the post it edits is the one the box shows: the latest-starting', () => {
    const newer: SpecialSchedule = { ...straddling, id: 'newer', from: WEEK.from, to: WEEK.to }
    expect(weekPostFor([straddling, newer], WEEK)!.id).toBe('newer')
  })
})

describe('setting the week’s times', () => {
  it('opened and left empty, nothing is added', () => {
    expect(withWeekTimes([], [], WEEK, [], OPTS)).toEqual([])
  })

  it('a time adds the week, holding just that time, on its date', () => {
    const [week, ...rest] = withWeekTimes([], [], WEEK, [{ id: 's', tefillah: 'shacharis', days: ['sat'], time: '9:30am' }], OPTS)
    expect(rest).toEqual([])
    expect(week).toMatchObject({ id: 'new', name: 'Times for Oct 25 – Oct 31', from: WEEK.from, to: WEEK.to, mode: 'replace', kind: 'week', postedAt: NOW })
    expect(week.whole).toBeUndefined()
    expect(week.minyanim).toEqual([{ id: 's', tefillah: 'shacharis', on: ['2026-10-31'], time: '9:30am' }])
  })

  it('emptied again, the new week goes again', () => {
    const added = withWeekTimes([], [], WEEK, [usual[0]], OPTS)
    expect(withWeekTimes(added, [], WEEK, [], { ...OPTS, id: 'other' })).toEqual([])
  })

  it('a week the guide has is the one changed', () => {
    const had: SpecialSchedule = { id: 'web', name: 'Times for Oct 25 – Oct 31', from: WEEK.from, to: WEEK.to, mode: 'replace', kind: 'week', postedBy: 'website', minyanim: [{ id: 'x', tefillah: 'shacharis', on: ['2026-10-31'], time: '10:00am' }] }
    const got = withWeekTimes([had], [had], WEEK, [{ id: 'x', tefillah: 'shacharis', days: ['sat'], time: '9:00am' }], OPTS)
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ id: 'web', minyanim: [{ id: 'x', time: '9:00am', on: ['2026-10-31'] }] })
  })

  it('another week, and a Yom Tov schedule, are left alone', () => {
    const other: SpecialSchedule = { id: 'next', name: 'Times for Nov 1 – Nov 7', from: '2026-11-01', to: '2026-11-07', mode: 'replace', kind: 'week', minyanim: [] }
    const yt: SpecialSchedule = { id: 'yt', name: 'Sukkos', from: '2026-10-26', to: '2026-10-27', mode: 'replace', minyanim: [] }
    expect(weekPostFor([other, yt], WEEK)).toBeNull()
  })

  it('a post running past the week: opened and left as it is, nothing changes', () => {
    expect(withWeekTimes([straddling], [straddling], WEEK, weekRowsFor([straddling], WEEK), OPTS)).toEqual([straddling])
  })

  it('a post running past the week: a Saturday added goes on this Saturday only, and last week’s stays', () => {
    const rows = [...weekRowsFor([straddling], WEEK), { id: 'k', tefillah: 'shacharis' as const, days: ['sat' as const], time: '9:00am' }]
    const [post] = withWeekTimes([straddling], [straddling], WEEK, rows, OPTS)
    expect(post.minyanim.find((m) => m.id === 'k')!.on).toEqual(['2026-10-31'])
    expect(post.minyanim.find((m) => m.id === 'last')!.on).toEqual(['2026-10-24'])
  })

  it('a post running past the week: a time changed here keeps the old one on the other week’s date', () => {
    const across: SpecialSchedule = { ...straddling, minyanim: [{ id: 'a', tefillah: 'shacharis', on: ['2026-10-24', '2026-10-31'], time: '9:15am' }] }
    const [post] = withWeekTimes([across], [across], WEEK, [{ id: 'a', tefillah: 'shacharis', days: ['sat'], time: '9:00am' }], OPTS)
    expect(post.minyanim).toEqual([
      { id: 'a', tefillah: 'shacharis', on: ['2026-10-31'], time: '9:00am' },
      { id: 'a-2026-10-24', tefillah: 'shacharis', on: ['2026-10-24'], time: '9:15am' },
    ])
  })

  it('a post running past the week: all taken out here, last week’s stays', () => {
    const [post] = withWeekTimes([straddling], [straddling], WEEK, [], OPTS)
    expect(post.minyanim).toEqual([straddling.minyanim[0]])
  })

  it('a day the post didn’t reach is held, not dropped', () => {
    const shabbos: SpecialSchedule = { ...straddling, from: '2026-10-30', to: '2026-10-31', minyanim: [] }
    const [post] = withWeekTimes([shabbos], [shabbos], WEEK, [{ id: 'k', tefillah: 'mincha', days: ['mon'], time: '6:00pm' }], OPTS)
    expect(post).toMatchObject({ from: '2026-10-26', to: '2026-10-31', minyanim: [{ id: 'k', on: ['2026-10-26'] }] })
  })
})

describe('whether a week changed', () => {
  it('a change in another week of the same post isn’t this week’s', () => {
    const next = { from: '2026-10-18', to: '2026-10-24' }
    const changed = withWeekTimes([straddling], [straddling], next, [{ id: 'last', tefillah: 'shacharis', days: ['sat'], time: '9:30am' }], OPTS)
    expect(weekDiffers([straddling], changed, next)).toBe(true)
    expect(weekDiffers([straddling], changed, WEEK)).toBe(false)
  })
})

describe('no minyan this week', () => {
  it('a new week, whole, with no minyanim', () => {
    const [week] = withNoMinyan([], WEEK, { id: 'new', now: NOW })
    expect(week).toMatchObject({ id: 'new', kind: 'week', mode: 'replace', whole: true, minyanim: [] })
    expect(isNoMinyan(week)).toBe(true)
  })

  it('the week the guide has, emptied', () => {
    const had: SpecialSchedule = { id: 'p', name: 'Shabbos', from: '2026-10-30', to: '2026-10-31', mode: 'replace', kind: 'week', minyanim: [{ id: 'x', tefillah: 'shacharis', on: ['2026-10-31'], time: '10:00am' }] }
    const got = withNoMinyan([had], WEEK, { id: 'new', now: NOW })
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ id: 'p', whole: true, minyanim: [] })
  })

  it('a post running past the week keeps its other dates; this week goes on its own', () => {
    const got = withNoMinyan([straddling], WEEK, { id: 'new', now: NOW })
    expect(got.find((s) => s.id === 'mekor')!.minyanim).toEqual([straddling.minyanim[0]])
    expect(isNoMinyan(weekPostFor(got, WEEK))).toBe(true)
  })

  it('a minyan added after it is the whole week: just that minyan', () => {
    const none = withNoMinyan([], WEEK, { id: 'new', now: NOW })
    const got = withWeekTimes(none, [], WEEK, [{ id: 'k', tefillah: 'shacharis', days: ['sat'], time: '9:00am' }], { id: 'other', now: NOW })
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ id: 'new', whole: true, minyanim: [{ id: 'k', on: ['2026-10-31'] }] })
    expect(isNoMinyan(got[0])).toBe(false)
  })
})

// Baron Hirsch of Memphis (Jan 1): its weekdays and its Shabbos are two
// posts, each with the Friday. The page takes Friday's Shacharis from the
// first and its evening from the second; Edit gave the whole day to the
// second, so Friday morning wasn't listed, and a change would have lost it.
describe('a weekdays post and a Shabbos post, both with the Friday', () => {
  const W = { from: '2026-12-27', to: '2027-01-02' }
  const post = (id: string, part: 'weekdays' | 'shabbos', from: string, to: string, minyanim: SpecialSchedule['minyanim']): SpecialSchedule => ({ id, name: id, from, to, mode: 'replace', kind: 'week', parts: [part], whole: true, postedBy: 'website', minyanim })
  const both = [
    post('wk', 'weekdays', '2026-12-31', '2027-01-01', [{ id: 'thu', tefillah: 'shacharis', on: ['2026-12-31'], time: '6:25am' }, { id: 'fri', tefillah: 'shacharis', on: ['2027-01-01'], time: '7:00am' }]),
    post('sh', 'shabbos', '2027-01-01', '2027-01-02', [{ id: 'sat', tefillah: 'shacharis', on: ['2027-01-02'], time: '9:00am' }]),
  ]
  const times = (schedules: readonly SpecialSchedule[]) => weekRowsFor(schedules, W).map((m) => `${m.days.join()} ${m.time}`).sort()
  const onPage = (schedules: readonly SpecialSchedule[]) =>
    withSchedules([], schedules, [{ date: '2026-12-31', weekday: 'thu' }, { date: '2027-01-01', weekday: 'fri' }, { date: '2027-01-02', weekday: 'sat' }] as never).minyanim.map((m) => m.time).sort()

  it('lists Friday morning', () => {
    expect(times(both)).toEqual(['fri 7:00am', 'sat 9:00am', 'thu 6:25am'])
  })

  it('keeps every other time, in Edit and on the page, when one is changed', () => {
    const rows = weekRowsFor(both, W).map((m) => (m.id === 'sat' ? { ...m, time: '9:15am' } : m))
    const after = withWeekTimes(both, both, W, rows, OPTS)
    expect(times(after)).toEqual(['fri 7:00am', 'sat 9:15am', 'thu 6:25am'])
    expect(onPage(after)).toEqual(['6:25am', '7:00am', '9:15am'])
  })

  it('a Friday morning added to a week with only Shabbos shows on the page', () => {
    const after = withWeekTimes([both[1]], [both[1]], W, [...weekRowsFor([both[1]], W), { id: 'new', tefillah: 'shacharis', days: ['fri'], time: '7:10am' }], OPTS)
    expect(onPage(after)).toEqual(['7:10am', '9:00am'])
  })
})
