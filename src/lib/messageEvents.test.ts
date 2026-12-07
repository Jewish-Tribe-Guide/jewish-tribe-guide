import { describe, expect, it } from 'vitest'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from './categories'
import { EVENTS_PAGE_FIELDS } from './eventsPage'
import { eventFiling, eventFilings, readEventDay, type EventRead, type EventsContext } from './messageEvents'

// Sent on Monday, Dec 7, 2026.
const SENT = '2026-12-07'

describe('readEventDay', () => {
  it.each([
    ['Sunday, December 13', '2026-12-13'],
    ['Dec 13th', '2026-12-13'],
    ['13 December', '2026-12-13'],
    ['12/13', '2026-12-13'],
    ['12/13/26', '2026-12-13'],
    ['January 3', '2027-01-03'],
    ['Dec 3', '2026-12-03'],
    ['today', '2026-12-07'],
    ['tonight', '2026-12-07'],
    ['tomorrow night', '2026-12-08'],
    ['Monday', '2026-12-07'],
    ['next Monday', '2026-12-14'],
    ['this Tues', '2026-12-08'],
    ['Thursday evening', '2026-12-10'],
    ['this Motzei Shabbos', '2026-12-12'],
    ['Motzash', '2026-12-12'],
    ['Erev Shabbos', '2026-12-11'],
    ['Shabbos afternoon', '2026-12-12'],
  ])('reads “%s” as %s', (written, date) => {
    expect(readEventDay(written, SENT)).toEqual({ date })
  })

  it('takes a date with no year as the next one, unless it’s within the week before it was sent', () => {
    expect(readEventDay('Nov 30', SENT)).toEqual({ date: '2026-11-30' })
    expect(readEventDay('Nov 29', SENT)).toEqual({ date: '2027-11-29' })
  })

  it('calls a weekly thing weekly', () => {
    for (const w of ['every Sunday', 'Sundays at 8', 'weekly', 'each Tuesday night', 'daily']) expect(readEventDay(w, SENT)).toEqual({ why: 'weekly' })
  })

  it('never guesses: a weekday that isn’t the date’s, or nothing it reads', () => {
    expect(readEventDay('Monday, December 13', SENT)).toEqual({ why: 'mismatch' })
    expect(readEventDay('February 30', SENT)).toEqual({ why: 'mismatch' })
    expect(readEventDay('soon', SENT)).toEqual({ why: 'unread' })
    expect(readEventDay('', SENT)).toEqual({ why: 'unread' })
  })

  it('doesn’t read a word a weekday starts as the weekday (“monthly”)', () => {
    expect(readEventDay('monthly', SENT)).toEqual({ why: 'unread' })
  })
})

const page = { id: 'events', label: 'Events', hasAddress: true, detailFields: EVENTS_PAGE_FIELDS, capabilities: { add: true } } as unknown as CategoryConfig
const MEKOR = '11111111-aaaa-4aaa-8aaa-000000000001'
const KESHER = '22222222-aaaa-4aaa-8aaa-000000000002'
const listing = (id: string, name: string, category: string, address = '1 Main St') => ({ id, name, category, address, anchorId: 'all', distance: 0 }) as DirectoryResource
const ctxOf = (extra: Partial<EventsContext> = {}): EventsContext => ({
  page,
  byId: new Map([
    [MEKOR, listing(MEKOR, 'Mekor Habracha', 'shul', '1500 Walnut St')],
    [KESHER, listing(KESHER, 'Kesher Israel', 'shul', '412 Lombard St')],
  ]),
  sentOn: SENT,
  today: SENT,
  onPage: [],
  pending: [],
  hostId: MEKOR,
  source: 'newsletter@mekor',
  ...extra,
})
const read = (extra: Partial<EventRead> = {}): EventRead => ({ name: 'Chanukah Party', date: 'Sunday, December 13', start: '17:00', end: '19:00', address: null, about: 'Latkes and a band.', hostId: null, ...extra })
const filed = (f: ReturnType<typeof eventFiling>) => {
  if (!('filed' in f)) throw new Error(`not filed: ${JSON.stringify(f)}`)
  return f.filed
}

describe('eventFiling', () => {
  it('files it as a new event on the events page, the date worked out and the newsletter’s shul hosting', () => {
    const { submission, note } = filed(eventFiling(read(), ctxOf()))
    expect(submission).toMatchObject({
      category: 'events',
      name: 'Chanukah Party',
      address: '1500 Walnut St',
      details: { when: { date: '2026-12-13', start: '17:00', end: '19:00' }, host: { id: MEKOR, name: 'Mekor Habracha' }, d: 'Latkes and a band.' },
      event: { source: 'newsletter@mekor', title: 'Chanukah Party', when: { date: '2026-12-13', start: '17:00', end: '19:00' } },
    })
    expect(submission).not.toHaveProperty('alreadyListed')
    expect(note).toContain('“Sunday, December 13”')
  })

  it('takes the host the message names over the newsletter’s, and the place it says over the host’s address', () => {
    const { submission, note } = filed(eventFiling(read({ hostId: KESHER, address: 'The JCC, 401 S Broad' }), ctxOf()))
    expect(submission.details).toMatchObject({ host: { id: KESHER, name: 'Kesher Israel' } })
    expect(submission.address).toBe('The JCC, 401 S Broad')
    expect(note).not.toContain('Where:')
  })

  it('takes the host’s address when the place it says isn’t a street address, and keeps the words for the admin', () => {
    const { submission, note } = filed(eventFiling(read({ hostId: KESHER, address: 'at Kesher Israel, in the social hall' }), ctxOf()))
    expect(submission.address).toBe('412 Lombard St')
    expect(note).toContain('Where: at Kesher Israel, in the social hall')
  })

  it('leaves the host empty when there’s none in the guide', () => {
    const { submission } = filed(eventFiling(read({ hostId: 'no-such' }), ctxOf({ hostId: null })))
    expect(submission.details).not.toHaveProperty('host')
    expect(submission.address).toBe('')
  })

  it('skips a service, a members-only event, a weekly one, one gone by and one too far ahead', () => {
    expect(eventFiling(read({ name: 'Mincha and Maariv' }), ctxOf())).toEqual({ skip: true })
    expect(eventFiling(read({ name: 'Members only dinner' }), ctxOf())).toEqual({ skip: true })
    expect(eventFiling(read({ date: 'every Sunday' }), ctxOf())).toEqual({ skip: true })
    expect(eventFiling(read({ date: 'December 5' }), ctxOf())).toEqual({ skip: true })
    expect(eventFiling(read({ date: 'April 20' }), ctxOf())).toEqual({ skip: true })
  })

  it('leaves a day it can’t read for the admin, with the words', () => {
    const f = eventFiling(read({ date: 'Monday, December 13' }), ctxOf())
    expect(f).toEqual({ left: expect.stringContaining('Chanukah Party, Monday, December 13') })
  })

  it('skips one already waiting in To do or already on the page that day', () => {
    const when = { date: '2026-12-13' }
    expect(eventFiling(read(), ctxOf({ pending: [{ name: 'Chanukah party!', when }] }))).toEqual({ skip: true })
    expect(eventFiling(read(), ctxOf({ onPage: [{ id: 'e1', name: 'CHANUKAH PARTY', when }] }))).toEqual({ skip: true })
    expect('filed' in eventFiling(read(), ctxOf({ pending: [{ name: 'Chanukah Party', when: { date: '2026-12-14' } }] }))).toBe(true)
  })

  it('marks one that may be a listed event, for the admin to compare', () => {
    const { submission } = filed(eventFiling(read({ name: 'Community Chanukah Party' }), ctxOf({ onPage: [{ id: 'e1', name: 'Chanukah Party', when: { date: '2026-12-13' } }] })))
    expect(submission).toMatchObject({ alreadyListed: { id: 'e1', name: 'Chanukah Party', date: '2026-12-13' } })
  })

  it('marks one the same host has listed that day under another name, unless the times are far apart', () => {
    const latke = (start?: string) => ({ id: 'e1', name: 'Latke Night', when: { date: '2026-12-13', ...(start ? { start } : {}) }, hostId: MEKOR })
    expect(filed(eventFiling(read(), ctxOf({ onPage: [latke('17:30')] }))).submission).toMatchObject({ alreadyListed: { id: 'e1', name: 'Latke Night' } })
    expect(filed(eventFiling(read(), ctxOf({ onPage: [latke('10:00')] }))).submission).not.toHaveProperty('alreadyListed')
  })

  it('marks one that may be waiting in To do already, and still files it', () => {
    const { submission } = filed(eventFiling(read({ name: 'Community Chanukah Party' }), ctxOf({ pending: [{ name: 'Chanukah Party', when: { date: '2026-12-13' } }] })))
    expect(submission).toMatchObject({ alsoWaiting: { name: 'Chanukah Party', date: '2026-12-13' } })
    expect(submission).not.toHaveProperty('alreadyListed')
  })

  it('leaves every event when the community has no page with a When field', () => {
    const noWhen = { ...page, detailFields: EVENTS_PAGE_FIELDS.filter((f) => f.type !== 'when') } as CategoryConfig
    expect(eventFiling(read(), ctxOf({ page: noWhen }))).toEqual({ left: expect.stringContaining('Chanukah Party') })
  })
})

describe('eventFilings', () => {
  it('files an event named twice in one message once', () => {
    const fs = eventFilings([read(), read({ name: 'Chanukah party', start: null, end: null }), read({ name: 'Kollel Melave Malka', date: 'Motzei Shabbos' })], ctxOf())
    expect(fs.map((f) => ('filed' in f ? f.filed.submission.name : f))).toEqual(['Chanukah Party', { skip: true }, 'Kollel Melave Malka'])
  })
})
