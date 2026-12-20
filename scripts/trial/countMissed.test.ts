import { describe, expect, it } from 'vitest'
import { countMissed } from './countMissed'

describe('countMissed', () => {
  it('counts one a line and skips blank lines', () => {
    expect(countMissed('Maariv Sun–Thu 8:00 PM\n\n  Shacharis Rosh Chodesh 6:40 AM  \n')).toBe(2)
  })
  it('counts a line ending ×N as N', () => {
    expect(countMissed('Shacharis Mon–Fri 7:30 AM ×5\nMincha Fri 4:15 PM x2\nMincha Sun 4:00 PM')).toBe(8)
  })
  it('counts nothing when empty or never filled in', () => {
    expect(countMissed('')).toBe(0)
    expect(countMissed(undefined)).toBe(0)
  })
  it("doesn't read a time's digits as a count", () => {
    expect(countMissed('Maariv 9:00 PM')).toBe(1)
  })
})
