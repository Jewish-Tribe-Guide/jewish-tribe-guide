import { describe, expect, it } from 'vitest'
import { readEruvDetails } from './eruvFields'

// Nov 9: the Eruv page has Fields like every page; a field an admin makes
// is kept in the eruv's `details`.


describe('readEruvDetails', () => {
  it('keeps short text, a yes and a few choices, by a field’s key; drops the rest', () => {
    expect(readEruvDetails({ certifiedBy: '  Rabbi A ', open: true, closed: false, empty: '  ', picks: ['a', '', 'b'], count: 3, 'bad key': 'x', hotline: '215', eruvStatus: 'up', nested: { a: 1 } })).toEqual({
      certifiedBy: 'Rabbi A',
      // A field like any other since tracker 110 (Nov 30); Status isn't text.
      hotline: '215',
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
