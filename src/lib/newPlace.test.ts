import { describe, expect, it } from 'vitest'
import { isNewPlace, NEW_PLACE_DAYS } from './newPlace'

const now = Date.parse('2026-12-16T12:00:00Z')
const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60 * 1000).toISOString()

describe('isNewPlace (job 15)', () => {
  it('a place added this month is new; one added before is not', () => {
    expect(isNewPlace(daysAgo(0), now)).toBe(true)
    expect(isNewPlace(daysAgo(NEW_PLACE_DAYS - 1), now)).toBe(true)
    expect(isNewPlace(daysAgo(NEW_PLACE_DAYS), now)).toBe(false)
    expect(isNewPlace(daysAgo(400), now)).toBe(false)
  })

  it('no date, or one that does not read, is not new', () => {
    expect(isNewPlace(undefined, now)).toBe(false)
    expect(isNewPlace('not a date', now)).toBe(false)
  })

  it('a date a little ahead of this clock (a phone set slow) is still new', () => {
    expect(isNewPlace(new Date(now + 60_000).toISOString(), now)).toBe(true)
  })
})
