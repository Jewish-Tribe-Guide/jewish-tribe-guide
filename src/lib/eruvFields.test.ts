import { describe, expect, it } from 'vitest'
import { ERUV_FIELDS, ERUV_PAGE_START, ownEruvFields, readEruvDetails } from './eruvFields'
import { ERUV_SCREEN } from './siteScreens'

// Nov 9: the Eruv page has Fields like every page; a field an admin makes
// is kept in the eruv's `details`.

const certified = { key: 'certifiedBy', label: 'Certified by', type: 'text' as const }

// A new Eruv page is made with its fields saved (Nov 30), as a ready-made
// page is: until then it was made empty and every read filled them in.
describe('a new Eruv page', () => {
  it('is made with its Status, four rows and Map, Where it goes in a box of its own, and no address or phone', () => {
    expect(ERUV_PAGE_START.detailFields.map((f) => f.key)).toEqual(['eruvStatus', 'covers', 'website', 'hotline', 'alertsUrl', 'eruvMap'])
    expect(ERUV_PAGE_START.listingParts).toEqual({ boxes: [{ title: 'Where it goes', fields: ['covers'] }] })
    expect(ERUV_PAGE_START).toMatchObject({ hasAddress: false, hasPhone: false })
  })

  it('the admin’s switch sends them when it makes the row', () => {
    expect(ERUV_SCREEN.starts).toEqual({ fields: ERUV_PAGE_START.detailFields, listingParts: ERUV_PAGE_START.listingParts, hasAddress: false, hasPhone: false })
  })
})

describe('the page’s own fields', () => {
  it('are the ones that aren’t an eruv’s columns, of a kind an eruv takes, and not hidden', () => {
    const fields = [...ERUV_FIELDS, certified, { key: 'photo', label: 'Photo', type: 'image' as const }, { key: 'old', label: 'Old', type: 'text' as const, renderAs: 'hidden' as const }]
    expect(ownEruvFields(fields)).toEqual([certified])
  })
})

describe('readEruvDetails', () => {
  it('keeps short text, a yes and a few choices, by a field’s key; drops the rest', () => {
    expect(readEruvDetails({ certifiedBy: '  Rabbi A ', open: true, closed: false, empty: '  ', picks: ['a', '', 'b'], count: 3, 'bad key': 'x', hotline: '215', nested: { a: 1 } })).toEqual({
      certifiedBy: 'Rabbi A',
      open: true,
      picks: ['a', 'b'],
      count: '3',
    })
  })

  it('cuts what’s far too long, and isn’t an object’s is null', () => {
    expect(readEruvDetails({ note: 'x'.repeat(900) })!.note).toHaveLength(600)
    expect(readEruvDetails('text')).toBeNull()
    expect(readEruvDetails(['a'])).toBeNull()
  })
})
