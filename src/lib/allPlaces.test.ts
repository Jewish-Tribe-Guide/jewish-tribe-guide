import { describe, expect, it } from 'vitest'
import type { DirectoryResource } from '@/types'
import { letterOf, nameMatches, placeLine, placesByLetter, placesShown } from './allPlaces'

const place = (name: string, category = 'food', address = ''): DirectoryResource =>
  ({ id: name, name, category, address, anchorId: 'all', distance: 0 }) as DirectoryResource

describe('placesShown', () => {
  it('keeps only places on a page of places that shows', () => {
    const categories = [
      { id: 'food', kind: 'listing' as const },
      { id: 'zmanim', kind: 'zmanim' as const },
    ]
    const shown = placesShown([place('A', 'food'), place('B', 'hidden'), place('C', 'zmanim')], categories)
    expect(shown.map((p) => p.name)).toEqual(['A'])
  })
})

describe('letterOf', () => {
  it('is the first letter, ignoring case and accents', () => {
    expect(letterOf('goldie')).toBe('G')
    expect(letterOf('Élan')).toBe('E')
  })
  it('is # for a name starting with a number or a sign', () => {
    expect(letterOf('18th St Shul')).toBe('#')
    expect(letterOf('“Quoted”')).toBe('#')
  })
})

describe('nameMatches', () => {
  it('finds every typed word anywhere in the name, ignoring apostrophes and case', () => {
    expect(nameMatches('Trader Joe’s', 'joes')).toBe(true)
    expect(nameMatches('Kesher Israel', 'israel kesher')).toBe(true)
    expect(nameMatches('Kesher Israel', 'kesher mekor')).toBe(false)
    expect(nameMatches('Anything', '  ')).toBe(true)
  })
})

describe('placesByLetter', () => {
  it('sorts A to Z under letters, # last', () => {
    const groups = placesByLetter([place('beta'), place('18th St'), place('Alpha'), place('apple'), place('Bagel')])
    expect(groups.map((g) => g.letter)).toEqual(['A', 'B', '#'])
    expect(groups[0].places.map((p) => p.name)).toEqual(['Alpha', 'apple'])
    expect(groups[1].places.map((p) => p.name)).toEqual(['Bagel', 'beta'])
  })
  it('lists every place it is given, once', () => {
    const all = ['Zed', 'alpha', '7 Eleven', 'Mekor', 'mekor b'].map((n) => place(n))
    expect(placesByLetter(all).flatMap((g) => g.places)).toHaveLength(all.length)
  })
  it('leaves out names without what is typed, and letters left empty', () => {
    const groups = placesByLetter([place('Goldie'), place('Kesher Israel'), place('Gold Bagels')], 'gold')
    expect(groups.map((g) => g.letter)).toEqual(['G'])
    expect(groups[0].places.map((p) => p.name)).toEqual(['Gold Bagels', 'Goldie'])
  })
})

describe('placeLine', () => {
  it('is the page and the street', () => {
    expect(placeLine({ address: '1500 Walnut St, Philadelphia, PA 19102' }, 'Shuls')).toBe('Shuls · 1500 Walnut St')
  })
  it('is the page alone without an address', () => {
    expect(placeLine({ address: '' }, 'Shuls')).toBe('Shuls')
  })
})
