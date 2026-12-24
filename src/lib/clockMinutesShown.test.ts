import { describe, expect, it } from 'vitest'
import { clockText } from './minyanText'
import { clockTime } from './upcomingDavening'

// A time on the hour keeps its minutes, as a shul's schedule prints it,
// so a column of times reads one shape (the user, Dec 15: "Yes, show
// 7:00"). Both of the guide's minyan formatters write it the same way.
describe('a minyan time on the hour', () => {
  for (const [name, fmt] of [['clockText', clockText], ['clockTime', clockTime]] as const) {
    it(`${name}: 7:00 AM, 12:00 PM, 12:00 AM, and 6:45 PM as before`, () => {
      expect(fmt(7 * 60)).toBe('7:00 AM')
      expect(fmt(12 * 60)).toBe('12:00 PM')
      expect(fmt(0)).toBe('12:00 AM')
      expect(fmt(18 * 60 + 45)).toBe('6:45 PM')
    })
  }
})
