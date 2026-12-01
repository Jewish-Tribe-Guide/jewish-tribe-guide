import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import { screenHeaderFromPath } from './screenHeaderFromPath'

const categories = [
  makeCategory({ id: 'restaurant', pluralLabel: 'Food' }),
  makeCategory({ id: 'eruv-information', pluralLabel: 'Eruv Information', detailFields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }] }),
  makeCategory({ id: 'zmanim', kind: 'zmanim', pluralLabel: 'Candle Lighting & Zmanim' }),
]
const strip = (sh: ReturnType<typeof screenHeaderFromPath>) => sh && { title: sh.title, back: !!sh.onBack, named: !!sh.named }

describe('screenHeaderFromPath', () => {
  it('names a category page, with a way back', () => {
    expect(strip(screenHeaderFromPath('/philly/restaurant', categories, null))).toEqual({ title: 'Food', back: true, named: false })
  })

  it('names a listing’s own page by its category, under the guide’s name', () => {
    expect(strip(screenHeaderFromPath('/philly/restaurant/abc', categories, null))).toEqual({ title: 'Food', back: true, named: true })
  })

  // Tracker 110 (Nov 30): an eruv is a listing, with its own page like any.
  it('names an eruv’s own page as any listing’s', () => {
    expect(strip(screenHeaderFromPath('/philly/eruv-information/center-city', categories, null))).toEqual({ title: 'Eruv Information', back: true, named: true })
  })

  it('names the eruv and zmanim pages', () => {
    expect(screenHeaderFromPath('/philly/eruv-information', categories, null)?.title).toBe('Eruv Information')
    expect(screenHeaderFromPath('/philly/eruv', categories, null)?.title).toBe('Eruv Information')
    expect(screenHeaderFromPath('/philly/zmanim', categories, null)?.title).toBe('Candle Lighting & Zmanim')
  })

  it('names a tab’s page by its tab, with no way back', () => {
    expect(strip(screenHeaderFromPath('/philly/you', categories, null))).toEqual({ title: 'You', back: false, named: false })
    expect(screenHeaderFromPath('/philly/you', categories, [{ target: 'you', label: 'Saved' }])?.title).toBe('Saved')
    expect(screenHeaderFromPath('/philly/changes', categories, null)?.title).toBe('What changed')
  })

  it('gives Feedback a way back unless it is a tab', () => {
    expect(strip(screenHeaderFromPath('/philly/feedback', categories, null))).toEqual({ title: 'Feedback', back: true, named: false })
    expect(strip(screenHeaderFromPath('/philly/feedback', categories, [{ target: 'feedback', label: 'Tell us' }]))).toEqual({ title: 'Tell us', back: false, named: false })
  })

  it('leaves the home, the map and anything it does not know to the logo', () => {
    for (const path of ['/philly', '/philly/map', '/philly/admin', '/philly/nowhere', '/philly/changes/validated/2026-11-20', '/philly/zmanim/today']) {
      expect(screenHeaderFromPath(path, categories, null)).toBeNull()
    }
  })
})
