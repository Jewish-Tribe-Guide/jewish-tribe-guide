import { describe, expect, it } from 'vitest'
import { glyphKeyById, glyphKeyOf, isPageIcon, PAGE_ICONS } from './pageIcon'
import { pageToCopy } from './readyMade'
import type { CategoryConfig } from './categories'

// A page's icon is its admin's pick (board J3), else its id's. A page has
// no kind to draw by (tracker 111 step 7).

describe('a page’s icon', () => {
  it('is the pick when there is one, whatever the page’s id', () => {
    expect(glyphKeyOf({ id: 'restaurant', icon: 'zmanim' })).toBe('zmanim')
    expect(glyphKeyOf({ id: 'eruv-information', icon: 'eruv' })).toBe('eruv')
  })
  it('is its id’s with none picked', () => {
    expect(glyphKeyOf({ id: 'restaurant', icon: '🍽️' })).toBe('restaurant')
    expect(glyphKeyOf({ id: 'shuls', icon: '📋' })).toBe('shuls')
  })
  it('a page found by id; an id that’s no page is its own key', () => {
    const pages = [{ id: 'bakery', icon: 'grocery' }]
    expect(glyphKeyById('bakery', pages)).toBe('grocery')
    expect(glyphKeyById('__hospitals__', pages)).toBe('__hospitals__')
  })
  it('is one of the fourteen line icons, never an emoji', () => {
    expect(PAGE_ICONS).toHaveLength(14)
    expect(isPageIcon('squares')).toBe(true)
    expect(isPageIcon('🍽️')).toBe(false)
  })
})

describe('a ready-made page', () => {
  it('brings its icon, picked, so the copy draws it whatever its own id', () => {
    const food = { id: 'restaurant', icon: 'restaurant', detailFields: [] } as unknown as CategoryConfig
    expect(pageToCopy(food).icon).toBe('restaurant')
  })
})
