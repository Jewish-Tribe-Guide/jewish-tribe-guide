import { describe, expect, it } from 'vitest'
import type { ZmanimData } from '@/types'
import { comingUpRows } from './homeRail'

const TZ = 'America/New_York'
const e = (iso: string, time: string) => ({ label: '', time, iso })
// Wednesday Dec 16 2026, noon in Philadelphia.
const WED = Date.parse('2026-12-16T17:00:00Z')
const zmanim = (extra: Partial<ZmanimData> = {}) =>
  ({
    shabbos: { candleLighting: e('2026-12-18T21:19:00Z', '4:19 PM'), havdalah: e('2026-12-19T22:23:00Z', '5:23 PM') },
    parsha: 'Parashat Vayigash',
    ...extra,
  }) as unknown as ZmanimData

describe('comingUpRows', () => {
  it('says the fast, the candles and when Shabbos ends, in order', () => {
    const rows = comingUpRows(zmanim({ fastPeriod: { name: "Asara B'Tevet", begins: e('2026-12-20T10:51:00Z', '5:51 AM'), ends: e('2026-12-20T22:15:00Z', '5:15 PM') } }), WED, TZ)
    expect(rows.map((r) => [r.over, r.title, r.under])).toEqual([
      ['Friday', 'Candle lighting 4:19 PM', 'Parashat Vayigash'],
      ['Shabbos', 'Shabbos ends 5:23 PM', undefined],
      ['Sunday · Fast day', "Asara B'Tevet", '5:51 AM to 5:15 PM'],
    ])
  })

  it('says Today and Tomorrow, and drops what has gone by', () => {
    const fri = Date.parse('2026-12-18T22:00:00Z') // after candles
    expect(comingUpRows(zmanim(), Date.parse('2026-12-17T17:00:00Z'), TZ)[0]!.over).toBe('Tomorrow')
    expect(comingUpRows(zmanim(), fri, TZ).map((r) => [r.over, r.title])).toEqual([['Tomorrow', 'Shabbos ends 5:23 PM']])
    expect(comingUpRows(zmanim(), Date.parse('2026-12-19T23:00:00Z'), TZ)).toEqual([])
  })

  it('keeps a fast that has begun until it ends', () => {
    const during = Date.parse('2026-12-20T15:00:00Z')
    const rows = comingUpRows(zmanim({ shabbos: { candleLighting: null, havdalah: null }, fastPeriod: { name: 'Fast', begins: e('2026-12-20T10:51:00Z', '5:51 AM'), ends: e('2026-12-20T22:15:00Z', '5:15 PM') } }), during, TZ)
    expect(rows.map((r) => r.over)).toEqual(['Today · Fast day'])
  })
})
