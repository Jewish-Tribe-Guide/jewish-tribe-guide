import { describe, expect, it } from 'vitest'
import { comingSaturday, gaveShabbosBefore, givesShabbos, inRereadHours, needsShabbosReread } from './shabbosReread'

const TZ = 'America/New_York'
// Friday Dec 4 2026; candle lighting in Philadelphia 4:16 PM.
const CANDLES = 16 * 60 + 16
const at = (local: string) => new Date(`2026-12-04T${local}:00-05:00`)

const week = (from: string, to: string, over: Record<string, unknown> = {}) => ({
  id: `${from}-${to}`,
  name: 'This week',
  from,
  to,
  mode: 'replace',
  kind: 'week',
  postedBy: 'website',
  minyanim: [{ id: 'm', tefillah: 'shacharis', time: '9:00 AM', on: [to] }],
  ...over,
})

describe('inRereadHours: a Friday, noon until an hour before candles', () => {
  it('not in the morning, which the morning run covers', () => {
    expect(inRereadHours(at('11:59'), TZ, CANDLES)).toBe(false)
  })
  it('from noon', () => {
    expect(inRereadHours(at('12:00'), TZ, CANDLES)).toBe(true)
    expect(inRereadHours(at('15:00'), TZ, CANDLES)).toBe(true)
  })
  it('not in the last hour before candle lighting', () => {
    expect(inRereadHours(at('15:16'), TZ, CANDLES)).toBe(false)
    expect(inRereadHours(at('15:15'), TZ, CANDLES)).toBe(true)
  })
  it('not without a candle lighting (Hebcal unreachable)', () => {
    expect(inRereadHours(at('13:00'), TZ, null)).toBe(false)
  })
  it('not on another day, though the hour fits', () => {
    expect(inRereadHours(new Date('2026-12-03T13:00:00-05:00'), TZ, CANDLES)).toBe(false)
    expect(inRereadHours(new Date('2026-12-05T13:00:00-05:00'), TZ, CANDLES)).toBe(false)
  })
  it('by the community’s own day: Friday 1 PM in Los Angeles is Friday 9 PM UTC', () => {
    expect(inRereadHours(new Date('2026-12-04T21:00:00Z'), 'America/Los_Angeles', 16 * 60 + 30)).toBe(true)
  })
})

describe('comingSaturday', () => {
  it('Friday gives the next day, Saturday itself', () => {
    expect(comingSaturday('2026-12-04')).toBe('2026-12-05')
    expect(comingSaturday('2026-12-05')).toBe('2026-12-05')
    expect(comingSaturday('2026-11-29')).toBe('2026-12-05')
  })
})

const SAT = '2026-12-05'

describe('givesShabbos', () => {
  it('a Shabbos part covering it, from any source', () => {
    expect(givesShabbos([week('2026-12-04', SAT, { parts: ['shabbos'], postedBy: undefined })], SAT)).toBe(true)
  })
  it('a whole week covering it', () => {
    expect(givesShabbos([week('2026-11-29', SAT)], SAT)).toBe(true)
  })
  it('not a weekdays part, which stops on Friday', () => {
    expect(givesShabbos([week('2026-11-29', '2026-12-04', { parts: ['weekdays'] })], SAT)).toBe(false)
  })
  it('not a Yom Tov schedule over the date', () => {
    expect(givesShabbos([week('2026-12-04', SAT, { kind: undefined })], SAT)).toBe(false)
  })
  it('nothing, or not a list', () => {
    expect(givesShabbos(undefined, SAT)).toBe(false)
    expect(givesShabbos([], SAT)).toBe(false)
  })
})

describe('gaveShabbosBefore: only what its own pages gave', () => {
  it('last week’s Shabbos part off its website', () => {
    expect(gaveShabbosBefore([week('2026-11-27', '2026-11-28', { parts: ['shabbos'] })], SAT)).toBe(true)
  })
  it('a whole week in October that took in a Saturday', () => {
    expect(gaveShabbosBefore([week('2026-10-22', '2026-10-24')], SAT)).toBe(true)
  })
  it('not a newsletter’s or a person’s week', () => {
    expect(gaveShabbosBefore([week('2026-10-25', '2026-10-31', { postedBy: undefined })], SAT)).toBe(false)
  })
  it('not weekday parts only', () => {
    expect(gaveShabbosBefore([week('2026-11-22', '2026-11-27', { parts: ['weekdays'] })], SAT)).toBe(false)
  })
  it('not a week Sunday to Thursday, with no Saturday in it', () => {
    expect(gaveShabbosBefore([week('2026-11-22', '2026-11-26')], SAT)).toBe(false)
  })
  it('not next week’s', () => {
    expect(gaveShabbosBefore([week('2026-12-11', '2026-12-12', { parts: ['shabbos'] })], SAT)).toBe(false)
  })
})

// Dec 4, as production stood: Lower Merion had last week's Shabbos off its
// page and none for this one; Mekor Habracha already had this Shabbos;
// Society Hill's weeks all came from its newsletter.
describe('needsShabbosReread', () => {
  const lms = [week('2026-11-27', '2026-11-28', { parts: ['shabbos'] }), week('2026-11-29', '2026-12-04', { parts: ['weekdays'] })]
  it('a shul with no Shabbos yet whose page gave one before', () => {
    expect(needsShabbosReread({ schedules: lms, waiting: [], saturday: SAT })).toBe(true)
  })
  it('not one that has this Shabbos', () => {
    expect(needsShabbosReread({ schedules: [...lms, week('2026-12-04', SAT, { parts: ['shabbos'] })], waiting: [], saturday: SAT })).toBe(false)
  })
  it('not one whose Shabbos waits in To do', () => {
    expect(needsShabbosReread({ schedules: lms, waiting: [[week('2026-12-04', SAT, { parts: ['shabbos'] })]], saturday: SAT })).toBe(false)
  })
  it('one whose waiting suggestion is something else', () => {
    expect(needsShabbosReread({ schedules: lms, waiting: [undefined, [week('2026-12-06', '2026-12-11', { parts: ['weekdays'] })]], saturday: SAT })).toBe(true)
  })
  it('not one whose pages never gave a Shabbos', () => {
    expect(needsShabbosReread({ schedules: [week('2026-10-25', '2026-10-31', { postedBy: undefined })], waiting: [], saturday: SAT })).toBe(false)
  })
})
