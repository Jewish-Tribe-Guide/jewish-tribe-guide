import { describe, expect, it } from 'vitest'
import { writesComingDates } from './pageDates'

const today = '2026-12-28'

describe('writesComingDates', () => {
  it('a page of usual times names no day to come', () => {
    expect(writesComingDates('Shacharis\nSunday 8:30 AM\nMon / Thu 6:45 AM\nMincha 15 minutes before sunset · Summer\nMaariv 6:30 PM · Winter', today)).toBe(false)
  })

  it('a month and a day still to come, however it is written', () => {
    for (const words of ['Shabbos, January 2: Mincha 4:25', 'Jan. 3rd Shacharis 8:00', 'Friday 1 January', 'the 2nd of January', 'Mincha 1/3 at 4:30', 'Week of 1/3/27', 'December 28']) expect(writesComingDates(words, today), words).toBe(true)
  })

  it('a date with no year is the one nearest today: last summer’s fast is gone by', () => {
    expect(writesComingDates('Tisha B’Av timetable\nWednesday, July 22nd\nMincha 8:15pm', today)).toBe(false)
    expect(writesComingDates('Selichot begin September 5', today)).toBe(false)
    expect(writesComingDates('Kiddush sponsored December 17', today)).toBe(false)
  })

  it('a year settles it', () => {
    expect(writesComingDates('July 22, 2027', today)).toBe(true)
    expect(writesComingDates('January 9, 2026', today)).toBe(false)
  })

  it('a calendar’s heading: a month and a year with any of it to come', () => {
    expect(writesComingDates('December 2026', today)).toBe(true)
    expect(writesComingDates('January 2027', today)).toBe(true)
    expect(writesComingDates('November 2026', today)).toBe(false)
  })

  it('a clock, a phone number and a fraction aren’t dates', () => {
    expect(writesComingDates('Shacharis 6:45 · Mincha 1:30 · call 215-555-0100 · 1/2 hour before sunset on 12/45', today)).toBe(false)
  })
})
