import { describe, expect, it, vi } from 'vitest'
import { TEST_NOW } from './testClock'

// vitest.setup.ts starts every test file at TEST_NOW (testClock.ts), so a
// test that reads the clock reads the same day on every run, in any year.
describe('the unit suite’s clock', () => {
  it('starts at the suite’s own moment, not the machine’s', () => {
    const since = Date.now() - Date.parse(TEST_NOW)
    expect(since).toBeGreaterThanOrEqual(0)
    // Time passes from there: a slow machine takes a while to get here.
    expect(since).toBeLessThan(10 * 60_000)
    expect(new Date().toISOString().slice(0, 10)).toBe(TEST_NOW.slice(0, 10))
  })

  it('is where fake timers start from too', () => {
    vi.useFakeTimers()
    try {
      expect(new Date().toISOString().slice(0, 10)).toBe(TEST_NOW.slice(0, 10))
    } finally {
      vi.useRealTimers()
    }
    expect(new Date().toISOString().slice(0, 10)).toBe(TEST_NOW.slice(0, 10))
  })

  it('still builds a date it is given', () => {
    expect(new Date('2027-07-04T12:00:00Z').toISOString()).toBe('2027-07-04T12:00:00.000Z')
    expect(new Date(2027, 6, 4).getMonth()).toBe(6)
    expect(new Date(0) instanceof Date).toBe(true)
  })
})
