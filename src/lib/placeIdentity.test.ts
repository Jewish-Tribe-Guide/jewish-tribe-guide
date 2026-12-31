import { describe, expect, it } from 'vitest'
import { knownPlaceAmong, samePlace, baseName } from './placeIdentity'

// Made-up places. Each case is a way the guide once got "which place is
// this?" wrong, or a way it must not start to.
describe('which place is this?', () => {
  it('1. Google’s identity settles it both ways: the same one, or two places whatever else agrees', () => {
    expect(samePlace({ name: 'Made-up Grill', placeId: 'g1' }, { name: 'Another Name Entirely', placeId: 'g1' })).toBe(true)
    // Two branches of a chain: one name, one website, one phone line even.
    expect(samePlace({ name: 'Elm Ice', placeId: 'g1', website: 'elmice.example', phone: '555-201-1000' }, { name: 'Elm Ice', placeId: 'g2', website: 'https://elmice.example/', phone: '555-201-1000' })).toBe(false)
  })

  it('2. a source’s own page for it, held in any field of the guide’s place', () => {
    const guide = { name: 'NY Bagel & Deli Shop', address: '1120 Ash St', details: { anything: 'https://www.vaad.example/kosher/new-york-bagel/' } }
    expect(samePlace({ name: 'New York Bagel', link: 'https://vaad.example/kosher/new-york-bagel' }, guide)).toBe(true)
    expect(samePlace({ name: 'New York Bagel', link: 'https://vaad.example/kosher/somewhere-else' }, guide)).toBe(false)
  })

  it('3. the same phone and names that could be one place’s: a misspelling, a street number a door off', () => {
    const guide = { name: 'Made-up Mediterranean Grille', address: '9311 Elm Rd', phone: '(555) 613-6110' }
    expect(samePlace({ name: 'Made-up Mediterranian Grille', address: '9313 Elm Rd', phone: '555.613.6110' }, guide)).toBe(true)
    // A counter inside a shop shares its phone and nothing of its name.
    expect(samePlace({ name: 'Elm Sushi', phone: '555-613-6110' }, guide)).toBe(false)
  })

  it('4. the same name, unless two different street numbers say two branches', () => {
    expect(samePlace({ name: 'Made-up Pizza' }, { name: 'Made-up Pizza', address: '10 Elm St' })).toBe(true)
    expect(samePlace({ name: 'Made-up Pizza', address: '99 Oak Ave' }, { name: 'Made-up Pizza', address: '10 Elm St' })).toBe(false)
  })

  it('4b. one building numbered two ways is one spot: a few doors off, or a digit mistyped', () => {
    expect(samePlace({ name: 'Made-up Enrichment Center', address: '345 Elm Ave, Elmtown' }, { name: 'Made-up Enrichment Center', address: '349 Elm Ave, Elmtown' })).toBe(true)
    expect(samePlace({ name: 'Made-up Bakery', address: '7878 Elm Ave, Elmtown' }, { name: 'Made-up Bakery', address: '7848 Elm Ave, Elmtown' })).toBe(true)
    // A branch elsewhere on the street is another place.
    expect(samePlace({ name: 'Elm Ice', address: '3417 Oak St, Elmtown' }, { name: 'Elm Ice', address: '3730 Oak St, Elmtown' })).toBe(false)
  })

  it('5. the same spot and names that begin with the same word of their own; a counter inside a shop is its own place', () => {
    expect(samePlace({ name: 'Mama’s Falafel', address: '18 S 20th St, Elmtown' }, { name: "Mama's Vegetarian Falafel", address: '18 S 20th St, Elmtown' })).toBe(true)
    expect(samePlace({ name: 'Rina’s South Street West', address: '2124 South St, Elmtown', phone: '555-428-3533' }, { name: "Rina's Italian Ice & Frozen Custard", address: '2124 South St, Elmtown', phone: '555-273-0573' })).toBe(true)
    expect(samePlace({ name: 'Simply Sushi – Oak Glatt', address: '137 Spruce St, Elmtown' }, { name: 'Oak Glatt', address: '137 Spruce St, Elmtown' })).toBe(false)
    expect(samePlace({ name: 'Elm Street Deli', address: '10 Elm St, Elmtown' }, { name: 'Made-up Pizza', address: '10 Elm St, Elmtown' })).toBe(false)
  })

  it('3b. a name a letter apart, at the same phone', () => {
    expect(samePlace({ name: 'Rollings Bakery', phone: '555-635-5524' }, { name: "Roling's Bakery", phone: '(555) 635-5524' })).toBe(true)
  })

  it('6. its own website, with names that could be one place’s and no two different street numbers', () => {
    expect(samePlace({ name: 'Made-up Shul of Elmtown', website: 'https://www.madeupshul.example/about' }, { name: 'Made-up Shul', website: 'madeupshul.example' })).toBe(true)
    // A chain's site is every branch's.
    expect(samePlace({ name: 'Elm Ice', address: '4 Oak Ave', website: 'elmice.example' }, { name: 'Elm Ice', address: '77 Ash Rd', website: 'elmice.example' })).toBe(false)
    // A site that lists other places is not theirs: a mikvah on a shul's site is not the shul.
    expect(samePlace({ name: 'Oak Street Mikvah', website: 'madeupshul.example' }, { name: 'Made-up Shul', website: 'madeupshul.example' })).toBe(false)
  })

  it('nothing in common is not the same place, and neither is a name alone that only starts alike', () => {
    expect(samePlace({ name: 'Made-up Grill', address: '4 Oak Ave', phone: '555-201-1000' }, { name: 'Elm Street Bagels', address: '9 Elm St', phone: '555-201-2000' })).toBe(false)
    expect(knownPlaceAmong({ name: 'Elm' }, [{ name: 'Elm Street Bagels' }])).toBe(false)
  })
})

describe('baseName', () => {
  it('leaves off how a place cooks, as Google does (Providence’s list, Dec 31)', () => {
    expect(samePlace({ name: 'Madeup Vegan Bakery & Cafe' }, { name: 'Madeup Bakery and Cafe', address: '727 East Ave, Elmtown, RI' })).toBe(true)
  })
  it('drops the branch, punctuation and filler words', () => {
    expect(baseName('The Kosher Grill – Xfinity Center')).toBe('grill')
    expect(baseName('Mia’s Meals – Falafel Bar')).toBe('mias meals')
    expect(baseName('Deluxe Kosher Catering Philadelphia')).toBe(baseName('Deluxe Catering Philadelphia'))
  })
})
