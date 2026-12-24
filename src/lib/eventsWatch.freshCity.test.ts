import { describe, it, expect } from 'vitest'
import { entryWhen, isCommunityEvent, saidTimes } from './eventsWatch'

// Faults seen when the events watch read a city it had never read (Dec
// 23). Made-up entries in those shapes.
describe('events from a city never read before', () => {
  it('a time written without its half of the day is not a morning time', () => {
    expect(entryWhen({ date: '2027-01-05', time: '7:30', end: null })).toEqual({ date: '2027-01-05' })
    expect(entryWhen({ date: '2027-01-05', time: '7:30', end: '9:00 pm' })).toEqual({ date: '2027-01-05', start: '19:30', end: '21:00' })
    expect(entryWhen({ date: '2027-01-05', time: '7:30 PM', end: null })).toEqual({ date: '2027-01-05', start: '19:30' })
    expect(entryWhen({ date: '2027-01-05', time: '11 a.m.', end: null })).toEqual({ date: '2027-01-05', start: '11:00' })
    // A 24-hour time says its half.
    expect(saidTimes('19:30', null)).toEqual({ start: '19:30', end: null })
  })

  it('a calendar’s all-day entry is not an event at midnight', () => {
    expect(entryWhen({ date: '2027-01-02', time: '12:00 AM', end: null })).toEqual({ date: '2027-01-02' })
    expect(entryWhen({ date: '2027-01-02', time: '12:00 AM', end: '11:59 PM' })).toEqual({ date: '2027-01-02' })
    expect(entryWhen({ date: '2027-01-02', time: '12:00 AM', end: '2:00 AM' })).toMatchObject({ start: '00:00' })
  })

  it('leaves out what a calendar notes about a day', () => {
    for (const t of ['Parshat Vayechi', 'Parashat Lech-Lecha', 'Rosh Chodesh Shevat', 'Rosh Chodesh', 'Shabbat Mevarchim', 'Christmas Day', "New Year's Day", 'Winter Break (County Schools)', 'Classes resume', 'No Religious School', 'Abridged Hours for Christmas Eve']) expect(isCommunityEvent(t), t).toBe(false)
    for (const t of ['Rosh Chodesh Women’s Circle', 'Parsha and Pizza with the Rabbi', 'New Year’s Eve Party', 'Winter Concert', 'Tu B’Shevat Seder', 'Shabbat Together']) expect(isCommunityEvent(t), t).toBe(true)
  })
  it('leaves off a person’s own occasion', () => {
    for (const t of ['Brit Mitzvah of Sam Made-up', 'Bat Mitzvah of Dana Levi', 'Dana Levi’s Bar Mitzvah', "Dana's Bat Mitzvah", 'Dana Levi Haftorah', 'Aufruf: Cohen and Levi', 'Baby Naming', 'Bris of baby boy Cohen', 'Shiva for a member']) expect(isCommunityEvent(t), t).toBe(false)
    for (const t of ['Adult B’nei Mitzvah', 'B’nai Mitzvah Family Workshop', 'Learn to Read Haftorah', 'Community Tu B’Shevat Seder']) expect(isCommunityEvent(t), t).toBe(true)
  })
})
