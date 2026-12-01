import { describe, expect, it } from 'vitest'
import type { CategoryConfig } from './categories'
import { SITE_SCREENS, screenState, siteScreenState } from './siteScreens'

const row = (kind: CategoryConfig['kind'], active?: boolean) => ({ id: kind, kind, pluralLabel: kind, active }) as CategoryConfig

describe('siteScreenState', () => {
  // Tracker 110 (Nov 30): every other page is a list of places. The Map has
  // no row, and an Eruv is a listing page with a Status and a Map.
  it('switches Candle Lighting only', () => {
    expect(SITE_SCREENS.map((s) => s.kind)).toEqual(['zmanim'])
  })

  it('reads no row and a hidden row as off, and a shown row as on', () => {
    expect(siteScreenState([row('zmanim', false), row('listing', true)]).map((s) => [s.screen.kind, s.on, s.row?.id])).toEqual([['zmanim', false, 'zmanim']])
    expect(screenState([], SITE_SCREENS[0])).toMatchObject({ on: false, row: undefined })
    expect(screenState([row('zmanim')], SITE_SCREENS[0])).toMatchObject({ on: true, row: { id: 'zmanim' } })
  })
})
