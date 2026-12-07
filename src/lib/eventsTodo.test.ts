import { describe, expect, it } from 'vitest'
import type { EnrichedSubmission } from '@/types'
import type { CategoryConfig } from './categories'
import { alreadyListedOf, alsoWaitingOf, eventSubline, eventThing } from './eventsTodo'
import { todoPlaces } from './todoPlaces'

// How To do says what the events watch filed (boards V3b–V3d, V5, V6).
const events = { id: 'events', label: 'Events', detailFields: [{ key: 'when', type: 'when', label: 'When' }, { key: 'host', type: 'host', label: 'Hosted by' }] } as unknown as CategoryConfig
const source = { readBy: 'automatic', from: 'BZBI’s calendar', named: 'BZBI', note: 'From their calendar: https://bzbi.org/events' }
const when = { date: '2026-12-09', start: '18:00' }
const filed = (operation: 'create' | 'update' | 'delete', payload: Record<string, unknown> = {}, current?: Record<string, unknown>) =>
  ({
    id: `s-${operation}`,
    target_type: 'listing',
    target_id: operation === 'create' ? null : 'r1',
    operation,
    status: 'pending',
    created_at: '2026-12-06T03:00:00Z',
    submitted_by: { name: 'BZBI' },
    payload: { category: 'events', name: 'Chanukah party', details: { when }, source, event: { source: 'https://bzbi.org/events', title: 'Chanukah party', when }, ...payload },
    current: current ? { id: 'r1', category: 'events', name: 'Chanukah party', address: '18th and Spruce', details: current } : null,
  }) as unknown as EnrichedSubmission

describe('the events watch on To do', () => {
  it('a new event is the day and where it came from', () => {
    expect(eventThing(filed('create'), events)).toEqual({ label: 'New event · Wed Dec 9 · from BZBI’s calendar', filter: 'new' })
    expect(eventSubline(filed('create'), events)).toBe('New event · from BZBI’s calendar, read Dec 6')
  })

  it('one on the same day as a listed one may already be listed', () => {
    const s = filed('create', { alreadyListed: { id: 'r9', name: 'Menorah lighting', date: '2026-12-08' } })
    expect(eventThing(s, events)?.label).toBe('New event · Wed Dec 9 · may already be listed')
    expect(alreadyListedOf(s)).toEqual({ id: 'r9', name: 'Menorah lighting', date: '2026-12-08' })
  })

  it('one like a new event already waiting may be one waiting', () => {
    const s = filed('create', { alsoWaiting: { name: 'Menorah lighting', date: '2026-12-09' } })
    expect(eventThing(s, events)?.label).toBe('New event · Wed Dec 9 · may be one waiting')
    expect(alsoWaitingOf(s)).toEqual({ name: 'Menorah lighting', date: '2026-12-09' })
    expect(alsoWaitingOf(filed('create'))).toBeNull()
  })

  it('a moved one says whether its time or its day moved', () => {
    expect(eventThing(filed('update', {}, { when: { date: '2026-12-09', start: '19:00' } }), events)?.label).toBe('Its time has a change')
    expect(eventThing(filed('update', {}, { when: { date: '2026-12-10', start: '18:00' } }), events)?.label).toBe('Its day has a change')
    expect(eventSubline(filed('update', {}, { when: { date: '2026-12-09', start: '19:00' } }), events)).toBe('Its time has a change · from their calendar, Dec 6')
  })

  it('a gone one is no longer on their calendar', () => {
    const s = filed('delete', {}, { when })
    expect(eventThing(s, events)).toEqual({ label: 'No longer on their calendar', filter: 'changes' })
    expect(eventSubline(s, events)).toBe('No longer on BZBI’s calendar · read Dec 6')
  })

  it('anything else is left to the usual wording', () => {
    const s = { ...filed('create'), payload: { category: 'food', name: 'X', details: {} } } as unknown as EnrichedSubmission
    expect(eventThing(s, events)).toBeNull()
    expect(eventSubline(s, events)).toBeNull()
  })

  it('the To do row says it, not "New place"', () => {
    const [p] = todoPlaces({ submissions: [filed('create')], responses: [], unmatched: [] }, new Map([['events', events]]))
    expect(p.things.map((t) => t.label)).toEqual(['New event · Wed Dec 9 · from BZBI’s calendar'])
  })
})
