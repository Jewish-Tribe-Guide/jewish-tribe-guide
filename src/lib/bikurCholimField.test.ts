import { describe, expect, it } from 'vitest'
import { bikurCholimFieldsOf, hasBikurCholim, type CategoryConfig, type CategoryField } from './categories'
import { hasPlacesFor } from './watchJobList'
import { ownSiteCategories } from './hoursJob'
import { normalizeField } from '@/components/admin/categoryEditorLogic'

// A page's bikur cholim sections drive Refuah's watch, the volunteer form's
// hospitals and the hours jobs' skip, by the field, whatever the page or
// the section is called (tracker 111 step 4).

const section = (over: Partial<CategoryField> = {}): CategoryField => ({ key: 'volunteers', type: 'contacts', label: 'Volunteers', holds: 'bikurCholim', ...over })
const page = (id: string, detailFields: CategoryField[]) =>
  ({ id, kind: 'listing', active: true, hasPhone: true, detailFields }) as Pick<CategoryConfig, 'id' | 'kind' | 'active' | 'hasPhone' | 'detailFields'>

describe('a bikur cholim field', () => {
  it('makes any page a hospital page, whatever it is called', () => {
    expect(hasBikurCholim({ detailFields: [section()] })).toBe(true)
    expect(bikurCholimFieldsOf({ detailFields: [{ key: 'x', type: 'text', label: 'X' }, section()] }).map((f) => f.key)).toEqual(['volunteers'])
  })

  it('leaves out a page whose contacts are something else', () => {
    expect(hasBikurCholim({ detailFields: [{ key: 'staff', type: 'contacts', label: 'Staff' }] })).toBe(false)
    expect(hasBikurCholim({ detailFields: [] })).toBe(false)
  })

  it('knows Philly’s six sections by their keys until migration 128 has run', () => {
    for (const key of ['liaisons', 'pantry', 'food_packages', 'accommodations', 'transportation', 'miscellaneous'])
      expect(hasBikurCholim({ detailFields: [{ key, type: 'contacts', label: key }] })).toBe(true)
  })

  it('puts Refuah’s watch on a community whose hospitals page has another name', () => {
    expect(hasPlacesFor('hospitals', [page('medical-centers', [section()])])).toBe(true)
    expect(hasPlacesFor('hospitals', [page('hospital', [{ key: 'staff', type: 'contacts', label: 'Staff' }])])).toBe(false)
  })

  it('keeps a hospital page off the site watch, which Refuah reads instead', () => {
    const site = [{ key: 'website', type: 'url', label: 'Website' }] as CategoryField[]
    expect(ownSiteCategories([page('medical-centers', [...site, section()]) as CategoryConfig]).map((c) => c.id)).toEqual([])
    expect(ownSiteCategories([page('hospital', site) as CategoryConfig]).map((c) => c.id)).toEqual(['hospital'])
  })

  it('loses the mark when the editor makes it anything but Contacts', () => {
    expect(normalizeField(section({ type: 'text' })).holds).toBeUndefined()
    expect(normalizeField(section()).holds).toBe('bikurCholim')
  })
})
