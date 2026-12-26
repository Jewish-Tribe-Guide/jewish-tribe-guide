import { describe, expect, it } from 'vitest'
import { knownPlaceAmong, samePlace } from './placeIdentity'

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

  it('5. the same street number and one name within the other; never two businesses at one address', () => {
    expect(samePlace({ name: 'Mama’s Falafel', address: '18 S 20th St' }, { name: "Mama's Vegetarian Falafel", address: '18 S 20th St, Elmtown' })).toBe(true)
    expect(samePlace({ name: 'Made-up Deli', address: '10 Elm St' }, { name: 'Made-up Pizza', address: '10 Elm St' })).toBe(false)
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
