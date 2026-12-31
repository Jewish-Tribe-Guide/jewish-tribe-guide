import { describe, expect, it } from 'vitest'
import { atItsListsPlace, heldToRules, unaccounted } from './listRules'
import type { DraftSubmission } from './placeDraftRun'
import type { CategoryConfig } from './categories'

// Made-up places throughout. The three rules of docs/design.md (Dec 31).
const food = { id: 'restaurant', detailFields: [{ key: 'kosherCert', type: 'select', label: 'Kosher Certification', holds: 'hechsher', options: [], caveat: { flagField: 'kosherPartial', noteField: 'kosherNote' } }] } as unknown as CategoryConfig
const LIST = 'https://vaad.example/list'
const draft = (over: Partial<DraftSubmission> = {}, look: DraftSubmission['draft']['look'] = []) => ({ category: 'restaurant', name: 'Made-up Grill', address: '4 Oak Ave, Elmtown, PA', phone: '(215) 555-0100', details: {}, draft: { given: LIST, sources: {}, look }, ...over }) as unknown as DraftSubmission

describe('rule 1: nothing on a list vanishes', () => {
  it('finds the row nothing accounts for, once, though two readings gave it', () => {
    const rows = [{ name: 'Made-up Buns', address: '5 Elm Blvd' }, { name: 'Made-up Buns', address: '904 W 36th St' }, { name: 'Made-up Buns', address: '904 West 36th Street' }, { name: 'Oak Cafe' }]
    expect(unaccounted(rows, [{ name: 'Made-up Buns', address: '5 Elm Boulevard' }, { name: 'Oak Cafe', address: '1 Pine St' }])).toEqual([{ name: 'Made-up Buns', address: '904 W 36th St' }])
  })
  // South Florida, Dec 31.
  it('a shop that begins alike a few doors down accounts for nobody but itself', () => {
    expect(unaccounted([{ name: 'Made-up Ari’s Bamboo Kitchen', address: '3322 Elm Rd' }], [{ name: 'Made-up Ari’s Pizza', address: '3330 Elm Rd' }])).toHaveLength(1)
    expect(unaccounted([{ name: 'Coffeetime@Elm' }], [{ name: 'Coffee Time', address: '20 Oak St' }])).toHaveLength(1)
  })
  it('a row named as left out is accounted for; one written two ways is one row', () => {
    expect(unaccounted([{ name: 'Oak Cafe (Pine Ave only)', address: '1 Pine Ave' }, { name: 'Elm Bottlers' }], [{ name: 'Oak Cafe', address: '1 Pine Ave' }, { name: 'Elm Bottlers' }])).toEqual([])
  })
})

describe('rule 2: a draft is the place its list means, or the admin is asked', () => {
  it('goes by the address or the phone the list gives; a name alone vouches for nothing', () => {
    expect(atItsListsPlace({ name: 'x', address: '4 Oak Avenue' }, draft())).toBe(true)
    expect(atItsListsPlace({ name: 'x', phone: '215-555-0100' }, draft())).toBe(true)
    expect(atItsListsPlace({ name: 'x', address: '900 Oak Avenue' }, draft())).toBe(false)
    expect(atItsListsPlace({ name: 'x' }, draft())).toBe(false)
  })
  it('asks when neither agrees, once, with what the list says; a draft that agrees is left as it was', () => {
    const asked = heldToRules({ name: 'Made-up Grill', address: '900 Oak Avenue' }, draft(), food, LIST)
    expect(asked.draft.look).toEqual([{ key: 'place', label: 'Google Maps', why: 'Its list says Made-up Grill, 900 Oak Avenue. Is this the place?', kind: 'doubt' }])
    expect(heldToRules({ name: 'Made-up Grill', address: '900 Oak Avenue' }, asked, food, LIST).draft.look).toHaveLength(1)
    const agrees = draft()
    expect(heldToRules({ name: 'Made-up Grill', address: '4 Oak Ave' }, agrees, food, LIST)).toBe(agrees)
  })
  // Queens's list, Dec 31: a caterer with the list's phone, at an address across the neighbourhood from the list's.
  it('says when the phone agrees and the address doesn’t; a few doors along is one building', () => {
    const d = draft()
    expect(heldToRules({ name: 'Made-up Grill', address: '900 Pine Street', phone: '215-555-0100' }, d, food, LIST).draft.look).toEqual([{ key: 'address', label: 'Address', why: 'Its list gives another: 900 Pine Street', kind: 'doubt' }])
    expect(heldToRules({ name: 'Made-up Grill', address: '8 Oak Ave', phone: '215-555-0100' }, d, food, LIST)).toBe(d)
  })
  it('never keeps its list’s own page as its website', () => {
    const d = draft({ details: { website: 'https://www.vaad.example/list' }, draft: { given: LIST, sources: { website: { from: 'site' } }, look: [] } } as never)
    expect(heldToRules({ name: 'Made-up Grill', address: '4 Oak Ave' }, d, food, LIST).details.website).toBeUndefined()
  })
})

describe('rule 3: a condition is never dropped', () => {
  const row = { name: 'Made-up Grill', address: '4 Oak Ave', all_kosher: false as const }
  it('one on no part of the draft is asked, in what words there are', () => {
    expect(heldToRules({ ...row, not_kosher: 'The bar' }, draft(), food, LIST).draft.look.map((l) => l.why)).toEqual(['Its list adds: The bar'])
    expect(heldToRules(row, draft(), food, LIST).draft.look.map((l) => l.why)).toEqual(['Its list adds: not all of it is certified'])
  })
  it('one already in the box for it, or asked, isn’t said twice', () => {
    const boxed = draft({ details: { kosherNote: 'The bar isn’t supervised.' } })
    expect(heldToRules(row, boxed, food, LIST)).toBe(boxed)
  })
})
