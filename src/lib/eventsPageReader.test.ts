import { describe, expect, it } from 'vitest'
import { hasWrittenDate, pageTextEntries, tidyEventsPage } from './eventsPageReader'

const TODAY = '2026-12-08'

describe('pageTextEntries', () => {
  it('reads each written date, into next year when it has passed', () => {
    expect(pageTextEntries([
      { name: 'Latkes', date: 'Wednesday, Dec. 9', start: '7pm', end: '9pm' },
      { name: 'Tu BiShvat Seder', date: 'Jan 31', start: null, end: null },
      { name: 'Film', date: '12/20', start: null, end: null },
    ], TODAY)).toEqual([
      { date: '2026-12-09', time: '7pm', end: '9pm', title: 'Latkes' },
      { date: '2027-01-31', time: null, end: null, title: 'Tu BiShvat Seder' },
      { date: '2026-12-20', time: null, end: null, title: 'Film' },
    ])
  })

  it('drops a day with no date written: a page isn’t sent on a day', () => {
    expect(pageTextEntries([
      { name: 'Party', date: 'Sunday', start: null, end: null },
      { name: 'Talk', date: 'tonight', start: null, end: null },
      { name: 'Class', date: 'Every Tuesday', start: null, end: null },
    ], TODAY)).toEqual([])
  })

  it('drops a weekday that isn’t that date’s', () => {
    expect(pageTextEntries([{ name: 'Concert', date: 'Monday, Dec. 9', start: null, end: null }], TODAY)).toEqual([])
  })
})

describe('tidyEventsPage', () => {
  it('keeps only events with a name and a date', () => {
    expect(tidyEventsPage({ events: [{ name: 'A', date: 'Dec 9' }, { name: 'B' }, 'x', { date: 'Dec 9' }] })).toEqual([{ name: 'A', date: 'Dec 9', start: null, end: null }])
    expect(tidyEventsPage(null)).toEqual([])
  })
})

it('hasWrittenDate', () => {
  expect(hasWrittenDate('Wednesday, Dec. 9 Offsite')).toBe(true)
  expect(hasWrittenDate('9 December')).toBe(true)
  expect(hasWrittenDate('Open Wednesday through Sunday, 10 to 5')).toBe(false)
})
