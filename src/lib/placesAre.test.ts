import { describe, expect, it } from 'vitest'
import { placeTypeOf, placesAreByCategory } from './placesAre'

// Tracker 101, 111: what a place is, from Google's types for it.
describe('placeTypeOf', () => {
  it('reads what Google’s types say the place is', () => {
    expect(placeTypeOf(['synagogue', 'place_of_worship', 'establishment'])).toBe('synagogue')
    expect(placeTypeOf(['pizza_restaurant', 'restaurant', 'food'])).toBe('food')
    expect(placeTypeOf(['bakery', 'store', 'food'])).toBe('food')
    expect(placeTypeOf(['supermarket', 'grocery_store', 'food', 'store'])).toBe('grocery')
    expect(placeTypeOf(['hospital', 'health'])).toBe('hospital')
  })

  it('takes the place for what it is first: a hotel with a restaurant is a hotel', () => {
    expect(placeTypeOf(['restaurant', 'lodging', 'hotel'])).toBe('hotel')
  })

  it('says nothing for types that mean none of these, or none, or not a list', () => {
    expect(placeTypeOf(['point_of_interest', 'establishment'])).toBeNull()
    expect(placeTypeOf(['barber_shop', 'store'])).toBeNull()
    expect(placeTypeOf([])).toBeNull()
    expect(placeTypeOf(undefined)).toBeNull()
    expect(placeTypeOf('restaurant')).toBeNull()
  })
})

// Tracker 111: a page is what most of its places are.
describe('placesAreByCategory', () => {
  const at = (category: string, googleTypes?: unknown) => ({ category, googleTypes })

  it('gives a page what at least half of the places Google told us about are', () => {
    const byPage = placesAreByCategory([
      at('eats', ['restaurant']), at('eats', ['cafe']), at('eats', ['lodging']),
      at('eats'), at('eats', []),
    ])
    expect(byPage.get('eats')).toEqual(['food'])
  })

  it('can be two things when they are half each', () => {
    expect(placesAreByCategory([at('stay', ['hotel']), at('stay', ['synagogue'])]).get('stay')).toEqual(['synagogue', 'hotel'])
  })

  it('leaves a page out when too few of its places are any one thing', () => {
    const byPage = placesAreByCategory([at('mixed', ['restaurant']), at('mixed', ['barber_shop']), at('mixed', ['point_of_interest'])])
    expect(byPage.has('mixed')).toBe(false)
  })

  it('leaves a page out that Google has told us nothing about', () => {
    expect(placesAreByCategory([at('mikvah'), at('mikvah', null)]).has('mikvah')).toBe(false)
  })
})
