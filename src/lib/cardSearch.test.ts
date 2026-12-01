import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import { cardMatches, categoryCards } from './cardSearch'

const synagogue = makeCategory({ id: 'synagogue', label: 'Synagogue', pluralLabel: 'Synagogues' })
const hospitals = makeCategory({ id: 'hosp', label: 'Hospital', pluralLabel: 'Hospitals' })
const zmanim = makeCategory({ id: 'z', label: 'Zmanim', pluralLabel: 'Zmanim', kind: 'zmanim' })
const eruv = makeCategory({ id: 'e', label: 'Eruv Information', pluralLabel: 'Eruv Information', kind: 'listing', detailFields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }] })

describe('categoryCards', () => {
  it('has a card for each listing category and each page, opening the right screen', () => {
    expect(categoryCards([synagogue, hospitals, zmanim, eruv]).map(({ id, view, title }) => ({ id, view, title }))).toEqual([
      { id: 'synagogue', view: 'synagogue', title: 'Synagogues' },
      { id: 'hosp', view: 'hosp', title: 'Hospitals' },
      { id: 'e', view: 'e', title: 'Eruv Information' },
      { id: 'zmanim', view: 'zmanim', title: 'Zmanim' },
    ])
  })

  it('answers the words people use that no title says', () => {
    const cards = categoryCards([synagogue, zmanim, eruv])
    const answering = (q: string) => cards.filter((c) => cardMatches(c, q, [synagogue, zmanim, eruv])).map((c) => c.id)
    expect(answering('havdalah')).toEqual(['zmanim'])
    expect(answering('candle lighting')).toEqual(['zmanim'])
    expect(answering('is the eruv up')).toEqual(['e'])
  })
})

// Tracker 111: a page's hidden words follow what its places and fields
// are, or its own name; never its kind or address.
describe('the words a page answers to that no title says', () => {
  const answers = (c: ReturnType<typeof makeCategory>, q: string) => cardMatches(categoryCards([c])[0], q, [c])
  it('a page whose places are restaurants, under any name', () => {
    expect(answers(makeCategory({ id: 'eats', label: 'Eatery', pluralLabel: 'Eateries', placesAre: ['food'] }), 'takeout')).toBe(true)
  })
  it('a page with bikur cholim fields', () => {
    const medical = makeCategory({ id: 'medical', label: 'Medical Center', pluralLabel: 'Medical Centers', detailFields: [{ key: 'liaisons', label: 'Liaisons', type: 'contacts', holds: 'bikurCholim' }] as never })
    expect(answers(medical, 'chaplain')).toBe(true)
  })
  it('a page with a Status field', () => {
    expect(answers(eruv, 'carrying')).toBe(true)
  })
  it('a page by its own name', () => {
    expect(answers(makeCategory({ id: 'm', label: 'Mikvah', pluralLabel: 'Mikvaot' }), 'immersion')).toBe(true)
  })
  it("never by the page's kind", () => {
    expect(answers(makeCategory({ id: 'x', label: 'Place', pluralLabel: 'Places', placeKind: 'food' }), 'takeout')).toBe(false)
  })
})

