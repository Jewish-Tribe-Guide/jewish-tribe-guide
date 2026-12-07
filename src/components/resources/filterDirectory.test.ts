import { describe, expect, it } from 'vitest'
import { makeListing } from '@/test/providerFixtures'
import { filterDirectory } from './filterDirectory'

const base = {
  matchesSearch: () => true,
  filterableBooleans: [],
  boolFilters: {},
  filterableSelects: [],
  selectFilters: {},
  hasFilters: {},
  openNow: false,
  hasFilterableHours: false,
  now: null,
  hoursFields: [],
  upvotes: false,
  byPopular: false,
  liveCount: () => 0,
}
const host = (id: string) => ({ id, name: id })
const items = [
  makeListing({ id: 'z', name: 'A late one', when: { date: '2026-12-20' }, by: host('kesher') }),
  makeListing({ id: 'p', name: 'B gone by', when: { date: '2026-12-01' } }),
  makeListing({ id: 't', name: 'C tonight', when: { date: '2026-12-05', start: '20:00' }, by: host('mekor') }),
  makeListing({ id: 'e', name: 'D earlier tonight', when: { date: '2026-12-05', start: '18:00' }, by: host('kesher') }),
]
const names = (l: { name: string }[]) => l.map((i) => i.name)

describe('filterDirectory: a page of dated things', () => {
  it('lists them soonest first, not by name, and drops the ones gone by once the day is known', () => {
    expect(names(filterDirectory(items, { ...base, whenKey: 'when', today: '2026-12-05' }))).toEqual(['D earlier tonight', 'C tonight', 'A late one'])
  })

  it('keeps every one until the day is known', () => {
    expect(names(filterDirectory(items, { ...base, whenKey: 'when', today: null }))).toHaveLength(4)
  })

  it('narrows to what one place hosts (?host=)', () => {
    expect(names(filterDirectory(items, { ...base, whenKey: 'when', today: '2026-12-05', host: { keys: ['by'], id: 'kesher' } }))).toEqual([
      'D earlier tonight',
      'A late one',
    ])
  })
})
