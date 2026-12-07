import { describe, expect, it } from 'vitest'
import { plan } from './food-short-descriptions.mjs'

// The user, Dec 7: fill in the Food places with no Short Description, in
// the style of the ones that have one. An admin's own description stays.
describe('food-short-descriptions', () => {
  const drafts = { 'Bagel Spot': 'Bagel Shop', Gone: 'Nothing' }

  it('fills in only a place with no description, keeping its other details', () => {
    const { writes } = plan(
      [
        { id: 1, name: 'Bagel Spot', details: { t: ['Dairy'] } },
        { id: 2, name: 'Bagel Spot', details: { s: '  ' } },
        { id: 3, name: 'Bagel Spot', details: { s: 'Their own words' } },
      ],
      drafts,
    )
    expect(writes).toEqual([
      { id: 1, name: 'Bagel Spot', details: { t: ['Dairy'], s: 'Bagel Shop' } },
      { id: 2, name: 'Bagel Spot', details: { s: 'Bagel Shop' } },
    ])
  })

  it('names a draft that matched no place', () => {
    expect(plan([{ id: 1, name: 'Bagel Spot', details: {} }], drafts).unmatched).toEqual(['Gone'])
  })
})
