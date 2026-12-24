import { describe, expect, it } from 'vitest'
import { eveningFrom, fromWheel, goToText, hhmm, presetMinutes, toWheel } from './goToTime'

// Board F12 (Dec 16): the quick buttons turn the wheel to times early
// enough that no minyan of that part of the day comes before them.
describe('Go to’s quick buttons', () => {
  it('Morning is 4:00 am and Afternoon 12:00 pm, all year', () => {
    expect(goToText(presetMinutes('morning', 900, 16 * 60 + 37))).toBe('4:00 am')
    expect(goToText(presetMinutes('afternoon', 900, 20 * 60 + 33))).toBe('12:00 pm')
  })

  it('Evening is half an hour before sunset, down to the half hour', () => {
    expect(goToText(eveningFrom(16 * 60 + 37))).toBe('4:00 pm') // Dec, sunset 4:37
    expect(goToText(eveningFrom(20 * 60 + 33))).toBe('8:00 pm') // Jun, sunset 8:33
    expect(goToText(eveningFrom(19 * 60 + 15))).toBe('6:30 pm') // sunset 7:15 → 6:45 → 6:30
    expect(goToText(eveningFrom(19 * 60))).toBe('6:30 pm') // exactly on the half hour
  })

  it('Now is the time now, down to the wheel’s five minutes', () => {
    expect(goToText(presetMinutes('now', 14 * 60 + 23, null))).toBe('2:20 pm')
  })
})

describe('the wheel', () => {
  it('reads twelve o’clock as 12, both sides of noon', () => {
    expect(toWheel(0)).toEqual({ hour: 12, minute: 0, pm: false })
    expect(toWheel(12 * 60)).toEqual({ hour: 12, minute: 0, pm: true })
    expect(fromWheel({ hour: 12, minute: 0, pm: false })).toBe(0)
    expect(fromWheel({ hour: 12, minute: 30, pm: true })).toBe(12 * 60 + 30)
    expect(fromWheel({ hour: 7, minute: 45, pm: true })).toBe(19 * 60 + 45)
  })

  it('writes the address’s time', () => {
    expect(hhmm(6 * 60 + 5)).toBe('06:05')
    expect(hhmm(18 * 60 + 15)).toBe('18:15')
  })
})
