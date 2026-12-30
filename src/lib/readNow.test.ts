import { describe, expect, it } from 'vitest'
import type { CategoryConfig } from './categories'
import { kosherLookup } from './readNow'
import type { KeptList } from './kosherJob'

// Add's "is it on a list": any community's lists, from the places each
// list's last read kept on its watch. Until Dec 30 it knew two lists,
// Keystone-K's and Mekor Habracha's, by the parsers written for their
// pages, and after those lists moved to the one reader it had nothing to
// look in. Made-up lists here.
const food = {
  id: 'eats', label: 'Eats', pluralLabel: 'Eats', active: true,
  detailFields: [
    { key: 'supervision', type: 'select', label: 'Supervision', holds: 'hechsher', multiSelect: true, options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }, { value: 'Other Vaad', label: 'Other Vaad' }] },
    { key: 't', type: 'select', label: 'Food Type', multiSelect: true, options: [{ value: 'Meat', label: 'Meat' }, { value: 'Dairy', label: 'Dairy' }, { value: 'Parve', label: 'Parve' }] },
    { key: 'k', type: 'url', label: 'Kosher Certification URL' },
  ],
} as unknown as CategoryConfig
const draft = { name: 'Made-up Grill', address: '1 Elm St', phone: '', details: {} }
const vaad: KeptList = { id: 'w1', who: 'Made-up Vaad', url: 'https://vaad.example/list', entries: [{ name: 'Made-up Grill', address: '1 Elm St', link: 'https://vaad.example/list/made-up-grill', food_types: ['Meat', 'Parve'] }] }
const other: KeptList = { id: 'w2', who: 'Other Vaad', url: 'https://other.example/places', entries: [{ name: 'Elm Street Bagels', address: '9 Elm St' }] }

describe('kosherLookup (KosherFound13, KosherNone13)', () => {
  it('no list read yet: nothing to say', () => {
    expect(kosherLookup(food, draft, [])).toBeNull()
    expect(kosherLookup(food, draft, [{ ...vaad, entries: null }])).toBeNull()
  })

  it('on a list: names it, with what Use it fills in: its certifier, each type it names, its page there', () => {
    const got = kosherLookup(food, draft, [vaad, other])!
    expect(got.lists).toHaveLength(1)
    expect(got.lists[0]).toMatchObject({ name: 'Made-up Vaad’s list', url: 'https://vaad.example/list/made-up-grill' })
    expect(got.lists[0].values).toEqual({ supervision: ['Made-up Vaad'], t: ['Meat', 'Parve'], k: 'https://vaad.example/list/made-up-grill' })
  })

  it('a place that says it all already is still on the list, with nothing left to fill in', () => {
    const full = { ...draft, details: { supervision: ['Made-up Vaad'], t: ['Meat', 'Parve'], k: 'https://vaad.example/list/made-up-grill' } }
    expect(kosherLookup(food, full, [vaad])!.lists).toEqual([{ name: 'Made-up Vaad’s list', url: 'https://vaad.example/list/made-up-grill', values: {} }])
  })

  it('another branch at another street number is not this place', () => {
    expect(kosherLookup(food, { ...draft, address: '77 Far Rd' }, [vaad])!.lists).toEqual([])
  })

  it('on none: says which it looked at', () => {
    const got = kosherLookup(food, { ...draft, name: 'Somewhere Else' }, [vaad, other])!
    expect(got.lists).toEqual([])
    expect(got.none).toBe('Not found on Made-up Vaad or Other Vaad’s list')
    expect(kosherLookup(food, { ...draft, name: 'Somewhere Else' }, [vaad])!.none).toBe('Not found on Made-up Vaad’s list')
    expect(kosherLookup(food, { ...draft, name: 'Somewhere Else' }, [vaad, other, { ...other, id: 'w3', who: 'Third-K' }])!.none).toBe('Not found on Made-up Vaad, Other Vaad or Third-K’s list')
  })
})
