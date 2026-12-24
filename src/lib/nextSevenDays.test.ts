import { describe, expect, it } from 'vitest'
import { dayLines, nextSevenDays, type NextRow } from './nextSevenDays'
import type { DateFacts, DayPosting, ScheduledMinyan, SpecialSchedule } from './schedules'
import type { MinyanDayKey } from './davening'

// The rows here are what withSchedules hands over: a week's minyanim keyed
// to their date's day and named for their schedule, the usual ones it
// stepped aside for carrying skipDates.
const KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
const dates: DateFacts[] = ['2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11', '2026-10-12', '2026-10-13', '2026-10-14'].map((date) => ({
  date,
  weekday: KEYS[new Date(`${date}T12:00:00Z`).getUTCDay()],
  yomTov: false,
  cholHamoed: false,
  festival: null,
  name: null,
}))
const keysFor = (d: DateFacts) => [d.weekday] as MinyanDayKey[]
const row = (id: string, days: string[], time: string, extra: Partial<ScheduledMinyan> = {}) =>
  ({ id, tefillah: 'shacharis', days, time, ...extra }) as ScheduledMinyan
const post = (name: string, from: string, to: string, extra: Partial<SpecialSchedule> = {}): SpecialSchedule => ({ id: name, name, from, to, mode: 'replace', kind: 'week', minyanim: [], ...extra })
const run = (minyanim: ScheduledMinyan[], schedules: SpecialSchedule[], posting: Record<string, DayPosting> = {}) =>
  nextSevenDays({ minyanim, posting, schedules, dates, keysFor, season: null, anchors: undefined })
/** Each band as source, then its entries as from–to:times. */
const read = (r: ReturnType<typeof run>) =>
  r.bands.map((b) => [b.source, ...b.days.map((d) => `${d.from.slice(8)}${d.to === d.from ? '' : `–${d.to.slice(8)}`}:${d.rows.map((x) => x.time).join(',')}`)])

describe('nextSevenDays (Dec 16)', () => {
  it('with no week, one usual band, and empty days next to each other run together', () => {
    const r = run([row('a', ['thu', 'mon'], '6:45am')], [])
    expect(r.hasWeek).toBe(false)
    expect(read(r)).toEqual([['usual', '08:6:45 AM', '09–11:', '12:6:45 AM', '13–14:']])
  })

  it('a posted Shabbos is its own band between usual ones, naming its post', () => {
    const bereishis = post('Shabbos Bereishis', '2026-10-09', '2026-10-10')
    const r = run(
      [row('a', ['thu', 'mon'], '6:45am'), row('w1', ['fri'], '6:10pm', { schedule: 'Shabbos Bereishis', tefillah: 'mincha_maariv' }), row('w2', ['sat'], '9:00am', { schedule: 'Shabbos Bereishis' })],
      [bereishis],
    )
    expect(r.hasWeek).toBe(true)
    expect(read(r)).toEqual([['usual', '08:6:45 AM'], ['week', '09:6:10 PM', '10:9:00 AM'], ['usual', '11:', '12:6:45 AM', '13–14:']])
    expect(r.bands[1].posts).toEqual([bereishis])
  })

  it('a whole week’s empty days are the week’s “No minyan”, not the usual times’', () => {
    const whole = post('Times for Oct 4 – Oct 10', '2026-10-04', '2026-10-10', { whole: true, postedBy: 'website' })
    const posting = Object.fromEntries(['2026-10-08', '2026-10-09', '2026-10-10'].map((d) => [d, { kind: 'schedule', name: whole.name, thisWeek: true } as DayPosting]))
    const r = run([row('a', ['mon'], '6:45am')], [whole], posting)
    expect(read(r)).toEqual([['week', '08–10:'], ['usual', '11:', '12:6:45 AM', '13–14:']])
    expect(r.bands[0].posts).toEqual([whole])
  })

  it('a day with a one-day addition is in the week’s band, its usual time beside it; a Yom Tov schedule is its own source', () => {
    const thu = post('Thu Oct 8', '2026-10-08', '2026-10-08', { kind: undefined, mode: 'add' })
    const yt = post('Sukkos 5787', '2026-10-12', '2026-10-12', { kind: undefined })
    const r = run([row('a', ['thu'], '6:45am'), row('t', ['thu'], '8:10am', { schedule: 'Thu Oct 8' }), row('y', ['mon'], '9:00am', { schedule: 'Sukkos 5787' })], [thu, yt])
    expect(read(r)).toEqual([['week', '08:6:45 AM,8:10 AM'], ['usual', '09–11:'], ['special', '12:9:00 AM'], ['usual', '13–14:']])
    expect(r.bands[0].days[0].rows.map((x) => x.source)).toEqual(['usual', 'week'])
  })

  it('a band’s line names the week’s own post before an addition, a newsletter’s before the website’s', () => {
    const site = post('site', '2026-10-08', '2026-10-10', { postedBy: 'website' })
    const news = post('news', '2026-10-09', '2026-10-10')
    const r = run([row('s', ['thu'], '7:00am', { schedule: 'site' }), row('n', ['fri'], '6:10pm', { schedule: 'news' })], [site, news])
    expect(r.bands[0].posts.map((p) => p.name)).toEqual(['news', 'site'])
  })
})

describe('nextSevenDays on Rosh Chodesh, a public holiday and a fast day (Dec 19)', () => {
  // Thu Oct 8 is the special day here; the rest are plain.
  const on = (special: MinyanDayKey) => (d: DateFacts) => [d.weekday, ...(d.date === '2026-10-08' ? [special] : [])] as MinyanDayKey[]
  const go = (special: MinyanDayKey, minyanim: ScheduledMinyan[]) => nextSevenDays({ minyanim, posting: {}, schedules: [], dates, keysFor: on(special), season: null, anchors: undefined })
  const thursday = (r: ReturnType<typeof go>) => r.days[0].rows.map((x) => x.time)

  it.each(['rosh_chodesh', 'holiday', 'fast_day'] as const)('a %s time stands in for the weekday’s, not beside it', (special) => {
    // Riverdale: Mon–Fri 6:30, Rosh Chodesh 6:20; Mekor: Sunday and
    // holidays 8:30, Thursday 6:45.
    const r = go(special, [row('a', ['mon', 'tue', 'wed', 'thu', 'fri'], '6:30am'), row('b', [special], '6:20am'), row('m', ['thu'], '1:30pm', { tefillah: 'mincha' })])
    expect(thursday(r)).toEqual(['6:20 AM', '1:30 PM'])
    expect(r.days[1].rows.map((x) => x.time)).toEqual(['6:30 AM'])
  })

  it('a row tagged for the weekday and the special day stays, and a week’s row stays', () => {
    const r = go('rosh_chodesh', [row('a', ['mon', 'thu', 'rosh_chodesh'], '7:15am'), row('b', ['rosh_chodesh'], '6:20am'), row('w', ['thu'], '8:00am', { schedule: 'This week' })])
    expect(thursday(r)).toEqual(['6:20 AM', '7:15 AM', '8:00 AM'])
  })
})

describe('nextSevenDays names a special day and says whose times it has (Dec 21)', () => {
  // Thu Oct 8 is the special day; its facts and day keys as dayKeysFor gives them.
  const at = (facts: Partial<DateFacts>, extraKeys: MinyanDayKey[] = []) => {
    const ds = dates.map((d) => (d.date === '2026-10-08' ? { ...d, ...facts } : d))
    return (minyanim: ScheduledMinyan[], schedules: SpecialSchedule[] = []) =>
      nextSevenDays({ minyanim, posting: {}, schedules, dates: ds, keysFor: (d) => [d.weekday, ...(d.date === '2026-10-08' ? extraKeys : [])] as MinyanDayKey[], season: null, anchors: undefined })
  }
  const thursday = (r: ReturnType<typeof nextSevenDays>) => ({ times: r.days[0].rows.map((x) => x.time), note: r.days[0].note })
  const sukkos = { yomTov: true, festival: 'Sukkos', name: 'Sukkos' }

  it('a Yom Tov with only the weekday’s times has no times posted, not the weekday’s', () => {
    const r = at(sukkos, ['yom_tov'])([row('a', ['thu'], '6:45am')])
    expect(thursday(r)).toEqual({ times: [], note: { name: 'Sukkos', mark: null, noTimes: true } })
  })

  it('a Yom Tov with the shul’s own Yom Tov times, or a schedule’s, shows them, marked green', () => {
    expect(thursday(at(sukkos, ['yom_tov'])([row('a', ['thu'], '6:45am'), row('y', ['yom_tov'], '9:00am')]))).toEqual({
      times: ['9:00 AM'],
      note: { name: 'Sukkos', mark: { own: true, text: 'Holiday times' } },
    })
    const yt = post('Sukkos 5787', '2026-10-08', '2026-10-08', { kind: undefined })
    expect(thursday(at(sukkos, ['yom_tov'])([row('a', ['thu'], '6:45am', { skipDates: ['2026-10-08'] }), row('s', ['thu'], '8:30am', { schedule: 'Sukkos 5787' })], [yt])).note?.mark).toEqual({ own: true, text: 'Holiday times' })
  })

  it('Chol HaMoed, Erev Yom Tov, a fast and Rosh Chodesh keep the usual times, marked grey', () => {
    const usual = [row('a', ['thu'], '6:45am')]
    expect(thursday(at({ cholHamoed: true, festival: 'Sukkos', name: 'Chol HaMoed' })(usual)).note).toEqual({ name: 'Chol HaMoed', mark: { own: false, text: 'Usual times' } })
    expect(thursday(at({ festival: 'Sukkos', name: 'Erev Sukkos' })(usual)).note?.name).toBe('Erev Sukkos')
    expect(thursday(at({ fastDay: true, fastName: 'Tzom Gedaliah' }, ['fast_day'])(usual))).toEqual({ times: ['6:45 AM'], note: { name: 'Tzom Gedaliah', mark: { own: false, text: 'Usual times' } } })
    expect(thursday(at({ roshChodesh: true }, ['rosh_chodesh'])(usual)).note).toEqual({ name: 'Rosh Chodesh', mark: { own: false, text: 'Usual times' } })
  })

  it('a fast’s or Rosh Chodesh’s own times are marked green, named for the day', () => {
    expect(thursday(at({ fastDay: true }, ['fast_day'])([row('a', ['thu'], '6:45am'), row('f', ['fast_day'], '6:30am')])).note).toEqual({ name: 'Fast day', mark: { own: true, text: 'Fast day times' } })
    expect(thursday(at({ roshChodesh: true }, ['rosh_chodesh'])([row('r', ['rosh_chodesh'], '6:20am')])).note?.mark).toEqual({ own: true, text: 'Rosh Chodesh times' })
    expect(thursday(at({ yomTov: false, festival: "Tisha B'Av", name: "Tisha B'Av", ownTimes: true })([row('t', ['thu'], '7:00am', { schedule: 'TB', tefillah: 'shacharis' })], [post('TB', '2026-10-08', '2026-10-08', { kind: undefined })])).note?.mark?.text).toBe('Fast day times')
  })

  it('a named day with no minyan says only “No minyan”, and isn’t run into the empty days beside it', () => {
    const r = at({ cholHamoed: true, festival: 'Sukkos', name: 'Chol HaMoed' })([row('a', ['mon'], '6:45am')])
    expect(r.days[0].note).toEqual({ name: 'Chol HaMoed', mark: null })
    expect(read(r)).toEqual([['usual', '08:', '09–11:', '12:6:45 AM', '13–14:']])
  })
})

describe('dayLines tells same-time minyanim apart (Dec 21)', () => {
  const line = (id: string, time: string, notes?: string, tefillah = 'shacharis') =>
    ({ minyan: { id, tefillah, days: ['sun'], time, notes }, time, source: 'usual' }) as NextRow
  const read = (rows: NextRow[]) => dayLines(rows).map((l) => [l.row.minyan.id, l.tell ?? '', l.count ?? 1].join(':'))

  it('a normal day gains no words, notes or not', () => {
    expect(read([line('a', '7:00 AM', 'In the chapel'), line('b', '1:45 PM', undefined, 'mincha')])).toEqual(['a::1', 'b::1'])
  })

  it('two lines that would read the same each carry their note', () => {
    expect(read([line('a', '9:00 AM', 'Main Sanctuary'), line('b', '9:00 AM', 'beit Midrash'), line('c', '10:00 AM', 'Family')])).toEqual([
      'a:Main Sanctuary:1',
      'b:Beit Midrash:1',
      'c::1',
    ])
  })

  it('ones with nothing to tell them apart are one line with a count', () => {
    expect(read([line('a', '9:00 AM'), line('b', '9:00 AM')])).toEqual(['a::2'])
    expect(read([line('a', '9:00 AM', 'Main'), line('b', '9:00 AM', 'main'), line('c', '9:00 AM', 'Youth')])).toEqual(['a:Main:2', 'c:Youth:1'])
  })

  it('a different prayer at the same time is not a clash', () => {
    expect(read([line('a', '6:00 PM', 'Upstairs'), line('b', '6:00 PM', 'Downstairs', 'maariv')])).toEqual(['a::1', 'b::1'])
  })
})
