import { describe, expect, it } from 'vitest'
import * as davening from './davening'
import type { Minyan, Tefillah } from './davening'
import { compareTimes, type ReadRegularTime, type RegularReading } from './scheduleUpdate'

// Step 2 of the shul rules review (Dec 2): usual times and a dated week
// stay apart, and "the same minyan" is said one way.

let n = 0
const newId = () => `n${++n}`
const t = (x: Partial<ReadRegularTime> & Pick<ReadRegularTime, 'tefillah' | 'time'>): ReadRegularTime => ({ id: newId(), days: [], quote: x.time, checked: true, ...x })
const usual = (times: ReadRegularTime[], complete = true): RegularReading => ({ kind: 'schedule', complete, season: null, title: null, startsOn: null, from: null, to: null, times })

describe('one "same minyan"', () => {
  const same = (a: Tefillah, b: Tefillah) => davening.sameMinyan(a, b)
  it('is in davening.ts, and a combined minyan is either of its parts', () => {
    expect(same('mincha', 'mincha')).toBe(true)
    expect(same('mincha_maariv', 'maariv')).toBe(true)
    expect(same('kabbalas_shabbos', 'mincha')).toBe(true)
    expect(same('mincha', 'mincha_maariv')).toBe(true)
  })
  it('a weekday Mincha isn’t its Maariv, and a time the reader couldn’t name isn’t every minyan', () => {
    expect(same('mincha', 'maariv')).toBe(false)
    expect(same('other', 'mincha')).toBe(false)
    expect(same('shacharis', 'mincha_maariv')).toBe(false)
  })
})

describe('compareTimes: a time the listing already has isn’t new', () => {
  // Mekor Habracha (Oct 19): a page with both seasons' times, its winter
  // Maariv on the listing as winter's. The paste box gets this too now.
  it('the other season’s row at that time', () => {
    const listing: Minyan[] = [{ id: 'w', tefillah: 'maariv', days: ['sun'], time: '8:00pm', season: 'winter' }]
    const u = compareTimes(listing, usual([t({ tefillah: 'maariv', days: ['sun'], time: '8:00 PM' })], false), { season: 'summer', newId })
    expect(u.rows.filter((r) => r.status === 'new')).toEqual([])
  })

  it('a row the page names its own way, and the listing’s isn’t taken off for it', () => {
    const listing: Minyan[] = [{ id: 'm', tefillah: 'mincha', days: ['fri'], time: '6:00pm' }]
    const u = compareTimes(listing, usual([t({ tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00 PM' })]), { season: null, newId })
    expect(u.rows.map((r) => [r.tefillah, r.status])).toEqual([['mincha', 'same']])
  })

  it('a different time is still new', () => {
    const listing: Minyan[] = [{ id: 'w', tefillah: 'maariv', days: ['sun'], time: '8:00pm', season: 'winter' }]
    const u = compareTimes(listing, usual([t({ tefillah: 'maariv', days: ['sun'], time: '9:00 PM' })], false), { season: 'summer', newId })
    expect(u.rows.map((r) => r.status)).toEqual(['new'])
  })
})

describe('usual and dated stay apart', () => {
  it('nothing holds a usual time up against a date', async () => {
    const read = await import('./shulPageRead')
    expect('yieldToDated' in read).toBe(false)
    expect('dropListed' in read).toBe(false)
  })
})
