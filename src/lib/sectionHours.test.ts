import { describe, expect, it } from 'vitest'
import { buildHours, byAppointment, clockTimesOn, daysFor, daysOn, forASeason } from './sectionHours'

const men = [{ key: 'men_s_hours', label: 'Men’s' }]
const shown = (r: ReturnType<typeof buildHours>) => (r ?? []).map((c) => `${c.key} ${(c.hours!.days as string[]).join(',')} ${c.hours!.closed ? 'closed' : `${c.hours!.open}-${c.hours!.close}`}`)

describe('daysOn', () => {
  it('reads the days a line names, and a range from one to the other', () => {
    expect(daysOn('Monday – Friday mornings: 5:00 – 8:00 AM').days).toEqual(['mon', 'tue', 'wed', 'thu', 'fri'])
    expect(daysOn('Sun-Thu 5am-12pm').days).toEqual(['sun', 'mon', 'tue', 'wed', 'thu'])
    expect(daysOn('Mon & Wed, 10 AM – 4 PM').days).toEqual(['mon', 'wed'])
    expect(daysOn('Shabbos 5am-10am').days).toEqual(['sat'])
    expect(daysOn('Saturday night through Thursday').days).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'sat'])
  })

  it('takes "before Shabbos" as a time, and Erev Shabbos as Friday', () => {
    expect(daysOn('Friday: 6:00 am until 1 hour before Shabbat').days).toEqual(['fri'])
    expect(daysOn('Erev Shabbos 1:00 PM').days).toEqual(['fri'])
  })

  it('says when a line means weekdays or every day, and nothing for a line with no day', () => {
    expect(daysOn('Weekdays 5:30 am – 10:00 am')).toEqual({ days: [], every: 'weekdays' })
    expect(daysOn('Open daily 9 AM to 5 PM')).toEqual({ days: [], every: 'all' })
    expect(daysOn('8:00 PM – 10:00 PM')).toEqual({ days: [], every: null })
  })
})

describe('clockTimesOn', () => {
  it('finds the times on a line, however written', () => {
    expect([...clockTimesOn('Weekdays 5:30 am – 10:00 am')]).toEqual([330, 600])
    expect(clockTimesOn('Sunday 5am-12pm').has(300) && clockTimesOn('Sunday 5am-12pm').has(720)).toBe(true)
    expect(clockTimesOn('5-10am').has(300)).toBe(true)
    expect(clockTimesOn('9:00 to noon').has(720)).toBe(true)
  })

  it('doesn’t take a count, a price or a phone number for a time', () => {
    expect([...clockTimesOn('Book 48 hours ahead. Appointments are 30 minutes, $18. Call 817-253-2804.')]).toEqual([])
    expect([...clockTimesOn('Friday 5am-1 hour before sunset')]).toEqual([300])
  })
})

describe('daysFor', () => {
  // AJU's page gives the whole week on one line.
  const week = 'Mon &Wed: 2:00pm –7:00pm // Tues & Thurs: 4:00pm-7:00pm // FRI: Closed // SUN:9:00am-4:00pm'
  it('gives each range on a line the days named just before it', () => {
    expect(daysFor(week, { open: 840, close: 1140 }).days).toEqual(['mon', 'wed'])
    expect(daysFor(week, { open: 960, close: 1140 }).days).toEqual(['tue', 'thu'])
    expect(daysFor(week, { open: 540, close: 960 }).days).toEqual(['sun'])
    expect(daysFor(week, 'closed').days).toEqual(['fri'])
  })

  it('takes the days after a range when none come before, and not a later sentence’s', () => {
    expect(daysFor('5am-12pm Sunday', { open: 300, close: 720 }).days).toEqual(['sun'])
    expect(daysFor('Use of the Dish Mikvah is by appointment Monday through Friday from 9 to 3pm. Before Pesach there will be some Sunday hours.', { open: 540, close: 900 }).days).toEqual(['mon', 'tue', 'wed', 'thu', 'fri'])
  })
})

describe('buildHours', () => {
  it('reads a week given on one line, range by range', () => {
    const page = ['MIKVAH HOURS', 'Mon &Wed: 2:00pm –7:00pm // Tues & Thurs: 4:00pm-7:00pm // FRI: Closed // SUN:9:00am-4:00pm']
    const r = { men_s_hours: [{ line: 2, days: ['mon', 'wed'], open: '14:00', close: '19:00' }, { line: 2, days: ['tue', 'thu'], open: '16:00', close: '19:00' }, { line: 2, days: ['fri'], closed: true }, { line: 2, days: ['sun'], open: '09:00', close: '16:00' }] }
    expect(shown(buildHours([r, r, r], men, page))).toEqual(['men_s_hours sun 09:00-16:00', 'men_s_hours mon,wed 14:00-19:00', 'men_s_hours tue,thu 16:00-19:00', 'men_s_hours fri closed'])
  })

  // B'nai Sephardim's men's hours, as the old reader gave them wrong.
  const lines = ['Men’s Mikvah', 'Weekdays 5:30 am – 10:00 am', 'Friday: 6:00 am until 1 hour before Shabbat', 'Sunday 7:00 am – 10:00 am']
  const weekdays = { line: 2, days: ['mon', 'tue', 'wed', 'thu', 'fri'], open: '05:30', close: '10:00' }
  const friday = { line: 3, days: ['fri'], open: null, close: null }
  const sunday = { line: 4, days: ['sun'], open: '07:00', close: '10:00' }
  const reading = { men_s_hours: [weekdays, friday, sunday] }

  it('gives a day its own line’s hours: "Weekdays" isn’t Friday when Friday has a line', () => {
    expect(shown(buildHours([reading, reading, reading], men, lines))).toEqual(['men_s_hours sun 07:00-10:00', 'men_s_hours mon,tue,wed,thu 05:30-10:00'])
  })

  it('keeps a day the line itself names, whatever the reading said of its days', () => {
    const page = ['Monday – Friday mornings: 5:00 – 8:00 AM', 'Erev Shabbat: 1:00 PM until candle lighting']
    const r = { men_s_hours: [{ line: 1, days: ['mon', 'tue', 'wed', 'thu'], open: '05:00', close: '08:00' }, { line: 2, days: ['fri'], open: null, close: null }] }
    expect(shown(buildHours([r, r, r], men, page))).toEqual(['men_s_hours mon,tue,wed,thu,fri 05:00-08:00'])
  })

  it('drops times that aren’t on the line', () => {
    const page = ['Sunday 5am-12pm', 'Shabbos 5am-10am']
    const r = { men_s_hours: [{ line: 1, days: ['sun'], open: '05:00', close: '12:00' }, { line: 2, days: ['sat'], open: '05:00', close: '12:00' }] }
    expect(shown(buildHours([r, r, r], men, page))).toEqual(['men_s_hours sun 05:00-12:00'])
  })

  it('keeps a line most readings gave, and not one only one did', () => {
    const one = { men_s_hours: [weekdays, friday] }
    expect(shown(buildHours([reading, one, one], men, lines))).toEqual(['men_s_hours mon,tue,wed,thu 05:30-10:00'])
    expect(buildHours([null, null], men, lines)).toBeNull()
    expect(buildHours([{ men_s_hours: [] }, null], men, lines)).toEqual([])
  })

  it('takes the readings’ days for a line that names none, when most agree', () => {
    const page = ['Sunday – Thursday', '8:00 PM – 10:00 PM']
    const a = { men_s_hours: [{ line: 2, days: ['sun', 'mon', 'tue', 'wed', 'thu'], open: '20:00', close: '22:00' }] }
    const b = { men_s_hours: [{ line: 2, days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], open: '20:00', close: '22:00' }] }
    expect(shown(buildHours([a, a, b], men, page))).toEqual(['men_s_hours sun,mon,tue,wed,thu 20:00-22:00'])
  })

  it('doesn’t take times given "by appointment" as hours, and keeps a range in another sentence', () => {
    const natick = ['Use of the Dish Mikvah is by appointment Monday through Friday from 9 to 3pm. Please call the office.']
    const k = { men_s_hours: [{ line: 1, days: ['mon', 'tue', 'wed', 'thu', 'fri'], open: '09:00', close: '15:00' }] }
    expect(buildHours([k, k, k], men, natick)).toEqual([])
    const scarsdale = ['The Mikveh is by appointment only for Men and Women. Please call (000) 000-0000 - Friday hours from 10-2pm sharp for Men.']
    const f = { men_s_hours: [{ line: 1, days: ['fri'], open: '10:00', close: '14:00' }] }
    expect(shown(buildHours([f, f, f], men, scarsdale))).toEqual(['men_s_hours fri 10:00-14:00'])
    const aju = ['*If you need an appointment outside our regular hours (Monday–Friday, 9:00am–2:00pm), please email us.']
    const r = { men_s_hours: [{ line: 1, days: ['mon', 'tue', 'wed', 'thu', 'fri'], open: '09:00', close: '14:00' }] }
    expect(shown(buildHours([r, r, r], men, aju))).toEqual(['men_s_hours mon,tue,wed,thu,fri 09:00-14:00'])
    expect(byAppointment('Open nightly 8:00 p.m. to 10:00 p.m. by appointment only.', { open: 1200, close: 1320 })).toBe(true)
  })

  it('reads "closed" only where the line says it', () => {
    const page = ['Sunday 9:00 AM – 1:00 PM', 'Closed Saturday']
    const r = { men_s_hours: [{ line: 1, days: ['sun'], open: '09:00', close: '13:00' }, { line: 2, days: ['sat'], closed: true, open: null, close: null }, { line: 1, days: ['mon'], closed: true, open: null, close: null }] }
    expect(shown(buildHours([r, r, r], men, page))).toEqual(['men_s_hours sun 09:00-13:00', 'men_s_hours sat closed'])
  })
})

// Written from a fault of the third set-aside batch (Dec 23), on a made-up page.
describe('hours given for a season', () => {
  const line = 'Men may use the mikvah before Shabbos from 3-6 pm in the summer, and 1:30 – 4 p.m. in the winter. The office is open 9:00 am to 5:00 pm.'
  it('aren’t the week’s hours', () => {
    expect(forASeason(line, { open: 15 * 60, close: 18 * 60 })).toBe(true)
    expect(forASeason(line, { open: 13 * 60 + 30, close: 16 * 60 })).toBe(true)
    const read = { menHours: [{ line: 1, open: '15:00', close: '18:00' }, { line: 1, open: '13:30', close: '16:00' }] }
    expect(buildHours([read, read, read], [{ key: 'menHours', label: "Men's Hours" }], [line])?.[0]?.value ?? []).toEqual([])
  })
  it('and hours in another sentence stay', () => {
    expect(forASeason(line, { open: 9 * 60, close: 17 * 60 })).toBe(false)
  })
})

