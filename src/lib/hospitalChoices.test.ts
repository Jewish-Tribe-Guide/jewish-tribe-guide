import { describe, expect, it } from 'vitest'
import { hospitalsOf } from './hospitalChoices'

// The volunteer form's "Where can you help?" lists the community's
// hospitals: its listings in a hospital kind of page, like any other place
// (Nov 29). Until then it read a separate table of four hospitals no admin
// could edit, so a hospital added as a listing never reached the form.

const listing = (id: string, name: string, category: string) => ({ id, name, category })

describe('hospitalsOf', () => {
  it('lists each listing in a hospital page, by name', () => {
    const categories = [{ id: 'hospital' }, { id: 'restaurant' }]
    const listings = [
      listing('3', 'Pennsylvania Hospital', 'hospital'),
      listing('1', 'Children’s Hospital of Philadelphia', 'hospital'),
      listing('2', 'Hospital Cafe', 'restaurant'),
    ]
    expect(hospitalsOf(categories, listings)).toEqual([
      { id: '1', name: 'Children’s Hospital of Philadelphia' },
      { id: '3', name: 'Pennsylvania Hospital' },
    ])
  })

  it('follows the kind an admin gave a page, not its address', () => {
    const categories = [{ id: 'medical-centers', placeKind: 'hospitals' as const }, { id: 'hospital', placeKind: 'plain' as const }]
    const listings = [listing('1', 'Einstein', 'medical-centers'), listing('2', 'Not one', 'hospital')]
    expect(hospitalsOf(categories, listings)).toEqual([{ id: '1', name: 'Einstein' }])
  })

  it('is empty for a community with no hospital page', () => {
    expect(hospitalsOf([{ id: 'restaurant' }], [listing('1', 'Cafe', 'restaurant')])).toEqual([])
  })
})
