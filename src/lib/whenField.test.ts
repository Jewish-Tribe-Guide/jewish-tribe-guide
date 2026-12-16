import { describe, expect, it } from 'vitest'
import { byWhen, comingUp, dayHeading, eventLinkFieldOf, readHost, readWhen, sameHost, sameWhen, whenText } from './whenField'
import { fmt } from './submissionDiff'
import { listingSearchText } from './searchListing'
import { makeCategory } from '@/test/providerFixtures'
import { listingChanges, sameFieldValue } from './listingDiff'
import { editorRows, rowIsEmpty, rowSummary } from './editorRows'
import { answerText, sampleAnswer } from './fieldLooks'
import { prepareSubmission } from './prepareSubmission'
import { timeText } from './minyanText'

describe('readWhen', () => {
  it('keeps a real date and the times as 24-hour', () => {
    expect(readWhen({ date: '2026-12-09', start: '7:30 PM', end: '9pm' })).toEqual({ date: '2026-12-09', start: '19:30', end: '21:00' })
  })
  it('is nothing without a real date', () => {
    expect(readWhen({ date: '2026-02-30' })).toBeNull()
    expect(readWhen('2026-12-09')).toBeNull()
    expect(readWhen(null)).toBeNull()
  })
  it('drops an end before the start', () => {
    expect(readWhen({ date: '2026-12-09', start: '20:00', end: '19:00' })).toEqual({ date: '2026-12-09', start: '20:00' })
  })
})

describe('readHost', () => {
  it('needs an id and a name', () => {
    expect(readHost({ id: 'a', name: ' Kesher  Israel ' })).toEqual({ id: 'a', name: 'Kesher Israel' })
    expect(readHost({ id: 'a' })).toBeNull()
    expect(readHost('a')).toBeNull()
  })
  it('is the same host by id, whatever its name was then', () => {
    expect(sameHost({ id: 'a', name: 'Old' }, { id: 'a', name: 'New' })).toBe(true)
    expect(sameHost({ id: 'a', name: 'X' }, null)).toBe(false)
  })
})

it('a When reads as a day and times', () => {
  expect(whenText({ date: '2026-12-09', start: '19:30', end: '21:00' })).toBe('Wed, Dec 9, 7:30 PM–9:00 PM')
  expect(sameWhen({ date: '2026-12-09', start: '19:30' }, { date: '2026-12-09', start: '7:30 PM' })).toBe(true)
})

it('today’s is still coming up; yesterday’s isn’t; none is never gone by', () => {
  expect(comingUp({ date: '2026-12-05' }, '2026-12-05')).toBe(true)
  expect(comingUp({ date: '2026-12-04' }, '2026-12-05')).toBe(false)
  expect(comingUp(undefined, '2026-12-05')).toBe(true)
})

it('sorts soonest first, then by start, none last', () => {
  const list = [{ date: '2026-12-10' }, undefined, { date: '2026-12-09', start: '20:00' }, { date: '2026-12-09', start: '09:00' }]
  expect([...list].sort(byWhen)).toEqual([{ date: '2026-12-09', start: '09:00' }, { date: '2026-12-09', start: '20:00' }, { date: '2026-12-10' }, undefined])
})

it('heads a day as today, tomorrow, a weekday this week, then the date', () => {
  expect(dayHeading('2026-12-05', '2026-12-05')).toBe('Today · Dec 5')
  expect(dayHeading('2026-12-06', '2026-12-05')).toBe('Tomorrow · Dec 6')
  expect(dayHeading('2026-12-11', '2026-12-05')).toBe('Friday · Dec 11')
  expect(dayHeading('2026-12-12', '2026-12-07')).toBe('Shabbos · Dec 12')
  expect(dayHeading('2026-12-16', '2026-12-05')).toBe('Wed, Dec 16')
})

// The queue shows what an edit proposes in words, not as JSON.
describe('the queue reads them', () => {
  it('a When as its day and times', () => {
    expect(fmt({ date: '2026-12-09', start: '19:30' }, { key: 'w', label: 'When', type: 'when' })).toBe('Wed, Dec 9, 7:30 PM')
  })
  it('a host as its name', () => {
    expect(fmt({ id: 'a', name: 'Kesher Israel' }, { key: 'h', label: 'Hosted by', type: 'host' })).toBe('Kesher Israel')
    expect(fmt(null, { key: 'h', label: 'Hosted by', type: 'host' })).toBe('—')
  })
})

it('a search finds an event by its host’s name', () => {
  const category = makeCategory({ id: 'events', detailFields: [{ key: 'host', label: 'Hosted by', type: 'host' }] })
  const text = listingSearchText({ id: 'e', name: 'Chanukah party', category: 'events', host: { id: 'a', name: 'Kesher Israel' } } as never, category)
  expect(text).toContain('kesher israel')
})

// The rest of the site reads them as what they are, not as JSON.
describe('the editor, the diff and a submission read them', () => {
  const when = { key: 'when', label: 'When', type: 'when' as const }
  const host = { key: 'host', label: 'Hosted by', type: 'host' as const }
  const events = makeCategory({ id: 'events', hasPhone: false, detailFields: [when, host] })

  it('an edit to the same time typed differently is no change; another host is', () => {
    expect(sameFieldValue('when', { date: '2026-12-09', start: '7:30 PM' }, { date: '2026-12-09', start: '19:30' })).toBe(true)
    expect(sameFieldValue('host', { id: 'a', name: 'Kesher' }, { id: 'a', name: 'Kesher Israel' })).toBe(true)
    expect(sameFieldValue('host', { id: 'a', name: 'Kesher' }, { id: 'b', name: 'Kesher' })).toBe(false)
  })

  it('the diff says the change in words', () => {
    const existing = { id: 'e', name: 'Party', category: 'events', when: { date: '2026-12-09', start: '19:30' } } as never
    const [c] = listingChanges(existing, { name: 'Party', details: { when: { date: '2026-12-10', start: '19:30' } } } as never, [when])
    expect(c.summary).toBe('Wed, Dec 9, 7:30 PM → Thu, Dec 10, 7:30 PM')
  })

  it('an editor row says the day and the host', () => {
    const rows = editorRows(events, {})
    const row = rows.find((r) => r.fields.some((f) => f.key === 'when'))!
    const v = { name: 'Party', address: '', phone: '', details: { when: { date: '2026-12-09', start: '19:30' }, host: { id: 'a', name: 'Kesher Israel' } } }
    expect(rowSummary(row, v, timeText)).toContain('Wed, Dec 9, 7:30 PM')
    expect(rowIsEmpty(row, { ...v, details: { when: { start: '19:30' } } })).toBe(true)
  })

  it('a field’s sample answer reads as words', () => {
    expect(answerText(when, sampleAnswer(when))).toBe('Wed, Dec 9, 7:30 PM')
    expect(answerText(host, sampleAnswer(host))).toBe('Kesher Israel')
  })

  it('a submission keeps the checked shape, or none', () => {
    const payload = { name: 'Party', address: '1 Main St', category: 'events', details: { when: { date: '2026-12-09', start: '7:30 PM', end: '7pm' }, host: { id: '', name: 'x' } } } as never as Parameters<typeof prepareSubmission>[0]
    prepareSubmission(payload, events, { operation: 'create' })
    expect(payload.details).toMatchObject({ when: { date: '2026-12-09', start: '19:30' }, host: null })
  })
})

it('eventLinkFieldOf: the page’s one link field, none with none or two (E1)', () => {
  const f = (...types: string[]) => ({ detailFields: types.map((type, i) => ({ key: `k${i}`, type })) })
  expect(eventLinkFieldOf(f('when', 'url'))).toBe('k1')
  expect(eventLinkFieldOf(f('when', 'host'))).toBeNull()
  expect(eventLinkFieldOf(f('url', 'when', 'url'))).toBeNull()
})
