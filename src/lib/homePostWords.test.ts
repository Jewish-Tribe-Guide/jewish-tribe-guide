import { describe, expect, it } from 'vitest'
import type { CategoryConfig } from './categories'
import type { DirectoryResource } from '@/types'
import { homePostWords } from './homePostWords'

// Made-up places only.
const now = new Date('2026-12-23T19:00:00Z')
const page = (fields: unknown[]) => ({ id: 'food', label: 'Food', pluralLabel: 'Food', detailFields: fields }) as unknown as CategoryConfig
const cert = { key: 'cert', label: 'Hechsher', type: 'select', renderAs: 'badge', filterable: true }
const items = { key: 'items', label: 'Kosher items', type: 'tags', showCountInHeader: true }
const place = (more: Record<string, unknown>) => ({ id: 'p', name: 'Made-up Market', category: 'food', ...more }) as unknown as DirectoryResource

describe('what the home says of a place beyond its name', () => {
  it('its badges, and what you’d find there by name: three and how many more', () => {
    const got = homePostWords(place({ cert: 'IKC', items: ['Challah', 'Wine', 'Grape Juice', 'Cheese', 'Deli'] }), page([cert, items]), now)
    expect(got.badges).toEqual(['IKC'])
    expect(got.things).toBe('Challah, wine, grape juice +2')
  })

  it('a place with none of it says nothing more', () => {
    expect(homePostWords(place({}), page([cert, items]), now)).toEqual({ badges: [], said: null, things: null, caution: null })
  })

  it('a page with no items field names no things', () => {
    expect(homePostWords(place({ items: ['Challah'] }), page([cert]), now).things).toBeNull()
  })
})
