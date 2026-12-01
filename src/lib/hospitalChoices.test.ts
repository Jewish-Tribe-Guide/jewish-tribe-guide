import { describe, expect, it } from 'vitest'
import { hospitalsOf } from './hospitalChoices'
import type { CategoryField } from './categories'

// The volunteer form's "Where can you help?" lists the community's
// hospitals: its listings on a page with a bikur cholim section, like any
// other place (Nov 29; by the field since Dec 1, tracker 111). Until then it read a separate table of four hospitals no admin
// could edit, so a hospital added as a listing never reached the form.

const listing = (id: string, name: string, category: string) => ({ id, name, category })
const contacts = (key: string, holds?: 'bikurCholim'): CategoryField => ({ key, label: key, type: 'contacts', ...(holds ? { holds } : {}) })
const page = (id: string, ...detailFields: CategoryField[]) => ({ id, detailFields })

describe('hospitalsOf', () => {
  it('lists each listing in a hospital page, by name', () => {
    const categories = [page('hospital', contacts('liaisons')), page('restaurant')]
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

  it('follows a page’s bikur cholim field, not its address', () => {
    const categories = [page('medical-centers', contacts('volunteers', 'bikurCholim')), page('hospital', contacts('staff'))]
    const listings = [listing('1', 'Einstein', 'medical-centers'), listing('2', 'Not one', 'hospital')]
    expect(hospitalsOf(categories, listings)).toEqual([{ id: '1', name: 'Einstein' }])
  })

  it('is empty for a community with no hospital page', () => {
    expect(hospitalsOf([page('restaurant')], [listing('1', 'Cafe', 'restaurant')])).toEqual([])
  })
})
