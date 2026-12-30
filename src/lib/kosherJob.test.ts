import { describe, expect, it } from 'vitest'
import type { CategoryConfig } from './categories'
import { isKosherJobCategory, kosherCounts, kosherPlaces, kosherSection, type KeptList } from './kosherJob'

// The Kosher certification page's comparison, on the places each list's
// last read kept (Dec 30). Until then it compared the guide with three
// lists by the parsers written for their pages: Keystone-K's list was not
// found at all once it moved to the one reader, and every place on Mekor's
// page counted as "on Mekor Habracha's list" whoever certifies it.
// Made-up lists here.
const eats = {
  id: 'eats', label: 'Eats', pluralLabel: 'Eats', active: true,
  detailFields: [
    { key: 'supervision', type: 'select', label: 'Supervision', holds: 'hechsher', multiSelect: true, options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }, { value: 'Other Vaad', label: 'Other Vaad' }] },
    { key: 't', type: 'select', label: 'Food Type', multiSelect: true, options: [{ value: 'Meat', label: 'Meat' }, { value: 'Dairy', label: 'Dairy' }] },
  ],
} as unknown as CategoryConfig
const shuls = { id: 'shuls', label: 'Shuls', pluralLabel: 'Shuls', active: true, detailFields: [{ key: 'minyanim', type: 'minyanim', label: 'Minyanim' }] } as unknown as CategoryConfig
const place = (id: string, name: string, certs: string[], over: Record<string, unknown> = {}) => ({ id, name, category: 'eats', status: 'approved', address: null, phone: null, details: { supervision: certs }, ...over })

const vaad: KeptList = {
  id: 'w-vaad', who: 'Made-up Vaad', url: 'https://vaad.example/list',
  entries: [
    { name: 'Made-up Grill', address: '4 Oak Ave', link: 'https://vaad.example/list/grill', food_types: ['Meat'] },
    { name: 'Elm Street Bagels', address: '9 Elm St' },
    // A row it gives under another certifier, which has a list of its own.
    { name: 'Other Deli', address: '2 Ash Rd', agency: 'Other Vaad' },
  ],
}
const other: KeptList = { id: 'w-other', who: 'Other Vaad', url: 'https://other.example/places', entries: [{ name: 'Other Deli', address: '2 Ash Rd' }] }

describe('kosherPlaces', () => {
  const listings = [
    place('1', 'Made-up Grill', ['Made-up Vaad'], { address: '4 Oak Ave', details: { supervision: ['Made-up Vaad'], t: ['Meat'] } }),
    place('2', 'Elm Street Bagels', [], { address: '9 Elm St' }),
    place('3', 'Other Deli', ['Other Vaad'], { address: '2 Ash Rd' }),
    place('4', 'Corner Cafe', ['Made-up Vaad']),
    place('5', 'Archived Grill', ['Made-up Vaad'], { status: 'archived' }),
    { ...place('6', 'A Shul', []), category: 'shuls' },
  ]
  const places = kosherPlaces({ listings, categories: [eats, shuls], lists: [vaad, other] })
  const of = (id: string) => places.find((p) => p.id === id)!

  it('lists the live places of pages with a Hechsher field, with what each says', () => {
    expect(places.map((p) => p.name)).toEqual(['Corner Cafe', 'Elm Street Bagels', 'Made-up Grill', 'Other Deli'])
    expect(of('1')).toMatchObject({ certs: ['Made-up Vaad'], levels: ['Meat'] })
  })

  it('a place is on a list when the list names it under its own certifier and the listing says so: what the night’s read confirms', () => {
    expect(of('1').on).toEqual([{ list: 'w-vaad', who: 'Made-up Vaad', name: 'Made-up Grill', url: 'https://vaad.example/list/grill', says: 'Meat' }])
    // Named by the list, and the listing doesn't say its certifier yet: the
    // list's card says so, not this.
    expect(of('2').on).toEqual([])
    // Says the certifier, and no list has it.
    expect(of('4').on).toEqual([])
  })

  it('a place a list gives under another certifier is on that certifier’s own list, not on this one', () => {
    expect(of('3').on.map((o) => o.list)).toEqual(['w-other'])
    expect(of('3').on[0]).toMatchObject({ who: 'Other Vaad', url: 'https://other.example/places', says: 'Other Vaad' })
  })

  it('a list not read yet, or paused, names nothing', () => {
    expect(kosherPlaces({ listings, categories: [eats], lists: [{ ...vaad, entries: null }] }).every((p) => p.on.length === 0)).toBe(true)
  })
})

describe('kosherSection and kosherCounts', () => {
  const on = [{ list: 'w', who: 'Made-up Vaad', name: 'x', url: '', says: '' }]
  it('a place waits while a list’s card for it does, is checked on a list, and not listed otherwise', () => {
    expect(kosherSection({ on, waiting: 1 })).toBe('to_check')
    expect(kosherSection({ on })).toBe('checked')
    expect(kosherSection({ on: [] })).toBe('not_listed')
  })

  it('counts them, and the lists that didn’t load', () => {
    const p = (id: string, waiting: number, listed: boolean) => ({ id, name: id, category: 'eats', certs: [], levels: [], on: listed ? on : [], waiting })
    expect(kosherCounts([p('a', 1, true), p('b', 0, true), p('c', 0, false)], 1)).toEqual({ checked: 1, toCheck: 1, cantRead: 0, didntLoad: 1, notListed: 1 })
  })
})

describe('isKosherJobCategory', () => {
  it('is a page with a Hechsher field, whatever it is called', () => {
    expect(isKosherJobCategory(eats)).toBe(true)
    expect(isKosherJobCategory(shuls)).toBe(false)
  })
})
