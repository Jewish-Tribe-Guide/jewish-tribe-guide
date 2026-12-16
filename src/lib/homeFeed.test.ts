import { describe, expect, it } from 'vitest'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { eventsThisWeek, placesOfTheDay } from './homeFeed'
import { addDays } from './isoDay'

const page = (id: string, fields: { key: string; type: string }[] = []) =>
  ({ id, kind: 'listing', label: id, pluralLabel: id, detailFields: fields }) as unknown as CategoryConfig
const food = page('food')
const events = page('events', [{ key: 'when', type: 'when' }])
const place = (id: string, category: string, extra: Record<string, unknown> = {}) =>
  ({ id, category, name: id, ...extra }) as unknown as DirectoryResource

describe('placesOfTheDay', () => {
  const listings = Array.from({ length: 10 }, (_, i) => place(`p${i}`, 'food', { googleDescription: `Place ${i}` }))

  it('picks only places with a description, on a page of places', () => {
    const picked = placesOfTheDay(
      [place('bare', 'food'), place('blank', 'food', { googleDescription: '  ' }), place('talk', 'events', { googleDescription: 'A talk', when: { date: '2026-12-17' } }), place('ok', 'food', { googleDescription: 'Good' })],
      [food, events],
      '2026-12-16',
    )
    expect(picked.today?.item.id).toBe('ok')
    expect(picked.yesterday).toBeNull()
  })

  it('keeps one place all day and moves on the next', () => {
    const a = placesOfTheDay(listings, [food], '2026-12-16')
    expect(placesOfTheDay(listings, [food], '2026-12-16').today?.item.id).toBe(a.today?.item.id)
    expect(placesOfTheDay(listings, [food], '2026-12-17').yesterday?.item.id).toBe(a.today?.item.id)
  })

  it('shows every place once before any comes round again', () => {
    const seen = Array.from({ length: 10 }, (_, i) => placesOfTheDay(listings, [food], addDays('2026-12-16', i)).today?.item.id)
    expect(new Set(seen).size).toBe(10)
  })

  it('is not alphabetical', () => {
    const order = Array.from({ length: 10 }, (_, i) => placesOfTheDay(listings, [food], addDays('2026-12-16', i)).today!.item.id)
    expect([...order].sort()).not.toEqual(order)
  })

  it('has nothing to say with no descriptions', () => {
    expect(placesOfTheDay([place('bare', 'food')], [food], '2026-12-16')).toEqual({ today: null, yesterday: null })
  })
})

describe('eventsThisWeek', () => {
  const on = (id: string, date: string, start?: string) => place(id, 'events', { when: { date, start } })

  it('keeps today through six days on, soonest first', () => {
    const got = eventsThisWeek(
      [on('later', '2026-12-22'), on('past', '2026-12-15'), on('tonight', '2026-12-16', '20:00'), on('morning', '2026-12-16', '09:00'), on('toofar', '2026-12-23'), place('noWhen', 'events')],
      [food, events],
      '2026-12-16',
    )
    expect(got.map((e) => e.item.id)).toEqual(['morning', 'tonight', 'later'])
  })

  it('reads only pages with a When field', () => {
    expect(eventsThisWeek([place('x', 'food', { when: { date: '2026-12-16' } })], [food, events], '2026-12-16')).toEqual([])
  })
})
