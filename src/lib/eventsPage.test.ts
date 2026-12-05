import { describe, expect, it } from 'vitest'
import { eventDayHeading, eventHref, eventPlaces, eventRows, eventsByDay, eventSourceLine } from './eventsPage'

// Saturday Dec 5, 2026 is "today" throughout.
const TODAY = '2026-12-05'

const listings = [
  { id: 'judah', name: 'Judah Touro', category: 'synagogue', events: [{ id: 'p', name: 'Chanukah party', date: '2026-12-09', start: '19:30' }, { id: 'old', name: 'Last week', date: '2026-11-28' }] },
  { id: 'aldi', name: 'ALDI', category: 'grocery' },
  { id: 'mekor', name: 'Mekor', category: 'synagogue', events: [{ id: 'k', name: 'Kiddush', date: '2026-12-05', start: '12:00' }, { id: 's', name: 'Shiur', date: '2026-12-09', start: '19:30' }] },
]
const places = eventPlaces(listings, (l) => (l as { events?: unknown }).events, (l) => `${l.id}-slug`)

describe('eventPlaces', () => {
  it('keeps only the places with events, with what a link needs', () => {
    expect(places.map((p) => p.id)).toEqual(['judah', 'mekor'])
    expect(places[0]).toMatchObject({ name: 'Judah Touro', category: 'synagogue', slug: 'judah-slug' })
  })
})

describe('eventRows', () => {
  it('lists every place’s events from today on, soonest first, ties by name', () => {
    expect(eventRows(places, TODAY).map((r) => `${r.event.date} ${r.event.name} @ ${r.place.name}`)).toEqual([
      '2026-12-05 Kiddush @ Mekor',
      '2026-12-09 Chanukah party @ Judah Touro',
      '2026-12-09 Shiur @ Mekor',
    ])
  })

  it('is one place’s only when `at` names it', () => {
    expect(eventRows(places, TODAY, 'judah').map((r) => r.event.name)).toEqual(['Chanukah party'])
    expect(eventRows(places, TODAY, 'nowhere')).toEqual([])
  })
})

describe('the days', () => {
  it('heads today, tomorrow, the week by its days, then by date', () => {
    expect(eventDayHeading('2026-12-05', TODAY)).toBe('Today · Dec 5')
    expect(eventDayHeading('2026-12-06', TODAY)).toBe('Tomorrow · Dec 6')
    expect(eventDayHeading('2026-12-11', TODAY)).toBe('Friday · Dec 11')
    expect(eventDayHeading('2026-12-12', TODAY)).toBe('Sat, Dec 12')
  })

  it('calls Saturday Shabbos within the week', () => {
    expect(eventDayHeading('2026-12-12', '2026-12-07')).toBe('Shabbos · Dec 12')
  })

  it('groups the rows by day, in order', () => {
    const days = eventsByDay(eventRows(places, TODAY), TODAY)
    expect(days.map((d) => [d.heading, d.rows.length])).toEqual([
      ['Today · Dec 5', 1],
      ['Wednesday · Dec 9', 2],
    ])
  })
})

it('says where we read an event, and when', () => {
  expect(eventSourceLine({ source: 'its newsletter', read: '2026-12-07' })).toBe('From its newsletter · Dec 7')
  expect(eventSourceLine({ source: 'its website' })).toBe('From its website')
  expect(eventSourceLine({ read: '2026-12-07' })).toBe('Added Dec 7')
  expect(eventSourceLine({})).toBeNull()
})

it('opens only a web address', () => {
  expect(eventHref(' https://example.org/party ')).toBe('https://example.org/party')
  expect(eventHref('javascript:alert(1)')).toBeNull()
  expect(eventHref('example.org')).toBeNull()
  expect(eventHref(undefined)).toBeNull()
})
