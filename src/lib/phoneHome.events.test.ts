import { describe, it, expect } from 'vitest'
import { eventsRowAnswer, rightNowAnswer } from './phoneHome'
import type { CategoryConfig } from './categories'
import type { DirectoryResource } from '@/types'

// Events as a row in Right now (the user, Dec 24: "like how we have food
// grocery and minyan"). A page with a When field answers what's on.
const events = { id: 'events', label: 'Event', pluralLabel: 'Events', kind: 'listing', active: true, detailFields: [{ key: 'when', type: 'when', label: 'When' }] } as unknown as CategoryConfig
const food = { id: 'food', label: 'Food', pluralLabel: 'Food', kind: 'listing', active: true, detailFields: [{ key: 'hours', type: 'hours', label: 'Hours' }] } as unknown as CategoryConfig
const ev = (id: string, date: string, start?: string) => ({ id, name: id, category: 'events', when: { date, ...(start ? { start } : {}) } }) as unknown as DirectoryResource

describe('the events row in Right now', () => {
  it('a page with a When field can answer, and nothing else answers as events', () => {
    expect(rightNowAnswer(events, [events, food], [ev('a', '2026-12-24')])).toBe('events')
    expect(rightNowAnswer(food, [events, food], [])).not.toBe('events')
  })

  it('counts this week, led by Today or Tonight when the first is today', () => {
    const all = [ev('a', '2026-12-24', '19:30'), ev('b', '2026-12-26', '10:30'), ev('c', '2026-12-29', '19:00'), ev('late', '2027-01-05', '18:30'), ev('gone', '2026-12-20', '19:00')]
    expect(eventsRowAnswer(events, all, '2026-12-24')).toBe('Tonight · 3 this week')
    expect(eventsRowAnswer(events, [ev('a', '2026-12-24', '10:00'), ev('b', '2026-12-26')], '2026-12-24')).toBe('Today · 2 this week')
    expect(eventsRowAnswer(events, [ev('b', '2026-12-26')], '2026-12-24')).toBe('1 this week')
    // Seven days: today and the six after it.
    expect(eventsRowAnswer(events, [ev('x', '2026-12-30'), ev('y', '2026-12-31')], '2026-12-24')).toBe('1 this week')
  })

  it('with none this week it says when the next is, and with none ahead says so', () => {
    expect(eventsRowAnswer(events, [ev('late', '2027-01-05', '18:30')], '2026-12-24')).toBe('Next Tue, Jan 5')
    expect(eventsRowAnswer(events, [ev('gone', '2026-12-20')], '2026-12-24')).toBe('None posted')
    expect(eventsRowAnswer(events, [], '2026-12-24')).toBe('None posted')
  })
})
