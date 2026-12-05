import { describe, expect, it } from 'vitest'
import { EVENTS_FIELD, eventDayText, eventLine, eventsChange, eventTimeText, mergeEvents, readEvent, readEvents, sameEvents, upcomingEvents, withEventsField } from './events'
import type { CategoryConfig } from './categories'

describe('readEvent', () => {
  it('needs a name and a real date', () => {
    expect(readEvent({ name: 'Party' })).toBeNull()
    expect(readEvent({ date: '2026-12-09' })).toBeNull()
    expect(readEvent({ name: 'Party', date: '2026-02-30' })).toBeNull()
    expect(readEvent({ name: 'Party', date: 'Dec 9' })).toBeNull()
    expect(readEvent('Party')).toBeNull()
    expect(readEvent([])).toBeNull()
  })

  it('reads times as people write them, and drops an end before the start', () => {
    expect(readEvent({ name: 'Party', date: '2026-12-09', start: '7:30 PM', end: '9pm' })).toMatchObject({ start: '19:30', end: '21:00' })
    expect(readEvent({ name: 'Party', date: '2026-12-09', start: '21:00', end: '20:00' })).not.toHaveProperty('end')
    expect(readEvent({ name: 'Party', date: '2026-12-09', start: 'evening' })).not.toHaveProperty('start')
  })

  it('gives an event without an id one from its date and name', () => {
    expect(readEvent({ name: 'Chanukah Party!', date: '2026-12-09' })!.id).toBe('2026-12-09-chanukahparty')
  })

  it('tidies text and drops parts that are not text', () => {
    const e = readEvent({ name: '  Chanukah   party ', date: '2026-12-09', note: 5, where: '' })!
    expect(e.name).toBe('Chanukah party')
    expect(e).not.toHaveProperty('note')
    expect(e).not.toHaveProperty('where')
  })
})

describe('readEvents', () => {
  it('is empty for anything that is not a list', () => {
    expect(readEvents(null)).toEqual([])
    expect(readEvents({ name: 'x' })).toEqual([])
  })

  it('sorts soonest first, untimed first on a day, and keeps one of each id', () => {
    const list = readEvents([
      { id: 'b', name: 'Late', date: '2026-12-09', start: '20:00' },
      { id: 'a', name: 'Next week', date: '2026-12-16' },
      { id: 'c', name: 'All day', date: '2026-12-09' },
      { id: 'b', name: 'Late again', date: '2026-12-09' },
    ])
    expect(list.map((e) => e.name)).toEqual(['All day', 'Late', 'Next week'])
  })
})

it('upcomingEvents keeps today and after', () => {
  const list = [
    { name: 'Gone', date: '2026-12-04' },
    { name: 'Today', date: '2026-12-05' },
    { name: 'Soon', date: '2026-12-06' },
  ]
  expect(upcomingEvents(list, '2026-12-05').map((e) => e.name)).toEqual(['Today', 'Soon'])
})

it('writes days and times the way the site does', () => {
  expect(eventDayText('2026-12-09')).toBe('Wed, Dec 9')
  expect(eventTimeText({ start: '19:30', end: '21:00' })).toBe('7:30 PM–9 PM')
  expect(eventTimeText({ start: '19:30' })).toBe('7:30 PM')
  expect(eventTimeText({})).toBe('')
  expect(eventLine({ id: 'x', name: 'Shiur', date: '2026-12-10' })).toBe('Thu, Dec 10: Shiur')
})

it('sameEvents ignores order and shape, not content', () => {
  const a = [{ id: 'a', name: 'A', date: '2026-12-09' }, { id: 'b', name: 'B', date: '2026-12-10' }]
  expect(sameEvents(a, [...a].reverse())).toBe(true)
  expect(sameEvents(a, [a[0], { ...a[1], note: 'x' }])).toBe(false)
})

it('eventsChange names what was added, removed and changed', () => {
  const before = [{ id: 'a', name: 'Party', date: '2026-12-09' }, { id: 'b', name: 'Shiur', date: '2026-12-10' }]
  const after = [{ id: 'a', name: 'Party', date: '2026-12-09', start: '19:00' }, { id: 'c', name: 'Kiddush', date: '2026-12-12' }]
  expect(eventsChange(before, after)).toBe('+ Kiddush · − Shiur · Changed: Party')
})

it('mergeEvents updates the same event on the same day and adds the rest, taking nothing off', () => {
  const current = [{ id: 'a', name: 'Chanukah party', date: '2026-12-09' }, { id: 'b', name: 'Shiur', date: '2026-12-10' }]
  const read = [{ name: 'Chanukah Party', date: '2026-12-09', start: '19:30' }, { name: 'Kiddush', date: '2026-12-12' }]
  const merged = mergeEvents(current, read)
  expect(merged.map((e) => e.name)).toEqual(['Chanukah Party', 'Shiur', 'Kiddush'])
  expect(merged[0]).toMatchObject({ id: 'a', start: '19:30' })
})

describe('withEventsField', () => {
  const page = (kind: CategoryConfig['kind'], detailFields: CategoryConfig['detailFields'] = []) => ({ kind, detailFields })

  it('gives every listing page the one field while on, and none while off', () => {
    const pages = [page('listing', [{ key: 'phone', label: 'Phone', type: 'tel' }]), page('zmanim')]
    const on = withEventsField(pages, true)
    expect(on[0].detailFields.map((f) => f.key)).toEqual(['phone', 'events'])
    expect(on[1].detailFields).toEqual([])
    expect(withEventsField(pages, false)).toEqual(pages)
  })

  it('never gives a page two, and takes a stored one off while off', () => {
    const stored = page('listing', [EVENTS_FIELD])
    expect(withEventsField([stored], true)[0].detailFields).toHaveLength(1)
    expect(withEventsField([stored], false)[0].detailFields).toEqual([])
  })

  it("leaves a page's own field called events alone", () => {
    const own = page('listing', [{ key: 'events', label: 'Events', type: 'textarea' }])
    expect(withEventsField([own], true)[0].detailFields).toEqual(own.detailFields)
  })
})
