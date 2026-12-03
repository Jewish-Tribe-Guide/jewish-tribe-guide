// One Friday rule (item 82, Dec 2). Friday morning is the weekdays', Friday
// night Shabbos's, and an early Friday Mincha at a clock time the weekdays'
// (Lower Merion's 12:18 PM Mincha Gedolah, Nov 25). It used to be decided
// in eleven places, four ways; the watch filed an early Mincha in the
// weekdays' part and the listing dropped it.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Minyan } from './davening'
import { usualBoxOf } from './minyanimBox'
import { isShabbosRow, shabbosPartOf } from './minyanText'
import { partsGiven, partsFromRead } from './timesParts'

const row = (tefillah: Minyan['tefillah'], days: Minyan['days'], time: string, anchor?: Minyan['anchor']): Minyan => ({ id: 'x', tefillah, days, time, ...(anchor ? { anchor, offsetMinutes: -10 } : {}) })

describe('one Friday rule', () => {
  it('the usual boxes put an early Friday Mincha in the weekdays', () => {
    expect(usualBoxOf('fri', row('mincha', ['fri'], '1:30 PM'))).toBe('weekday')
    expect(usualBoxOf('fri', row('mincha', ['fri'], '5:30 PM'))).toBe('shabbos')
    expect(usualBoxOf('fri', row('mincha', ['fri'], '10 min before candle lighting', 'candle_lighting'))).toBe('shabbos')
    expect(usualBoxOf('fri', row('shacharis', ['fri'], '7:00 AM'))).toBe('weekday')
    expect(usualBoxOf('fri', row('kabbalas_shabbos', ['fri'], '6:00 PM'))).toBe('shabbos')
  })

  it('a Sunday-to-Friday 1:30 Mincha isn’t a Shabbos row or Friday night', () => {
    const m = row('mincha', ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], '1:30 PM')
    expect(isShabbosRow({ ...m, days: ['fri'] })).toBe(false)
    expect(shabbosPartOf({ ...m, days: ['fri', 'sat'] })).not.toBe('friday')
  })

  it('a page’s parts count an early Friday Mincha as the weekdays’', () => {
    expect(partsGiven([{ kind: 'schedule', rows: [{ day: 'fri', tefillah: 'mincha', time: '1:30 PM', status: 'new' }] }])).toEqual([{ part: 'weekday', size: 1 }])
    expect(partsFromRead(['Mincha Fri 1:30 PM'])).toEqual([{ part: 'weekday', size: 1 }])
    expect(partsFromRead(['Mincha Fri 5:30 PM'])).toEqual([{ part: 'shabbos', size: 1 }])
  })

  // The rule lives in davening.ts (fridayIsShabbos). A Friday split by
  // Shacharis alone anywhere else is the old rule back.
  it('nothing else splits Friday by Shacharis alone', () => {
    const files: string[] = []
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)) files.push(p)
      }
    }
    walk('src')
    const old = /'fri'.{0,40}(tefillah|t) [!=]== 'shacharis'|=== 'shacharis'.{0,40}'fri'/
    expect(files.filter((f) => old.test(readFileSync(f, 'utf8')))).toEqual([])
  })
})
