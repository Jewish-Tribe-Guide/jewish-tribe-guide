import { describe, expect, it } from 'vitest'
import type { CategoryConfig } from './categories'
import { isPlaceListWatch, knownByName, listGoneFiled, listGoneNote, listStanding, PLACE_LIST_CREATOR, sameListName, saysCertifier, tooManyGone } from './placeListWatch'

// Made-up places and a made-up certifier throughout. The page and its
// hechsher field are named as no real one is, so nothing here can pass by
// a name written into the code.
const eats = { id: 'eats', label: 'Eats', pluralLabel: 'Eats', active: true, detailFields: [{ key: 'supervision', type: 'select', label: 'Supervision', holds: 'hechsher', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }, { value: 'Other Vaad', label: 'Other Vaad' }] }] } as unknown as CategoryConfig
const shuls = { id: 'shuls', label: 'Shuls', pluralLabel: 'Shuls', active: true, detailFields: [{ key: 'minyanim', type: 'minyanim', label: 'Minyanim' }] } as unknown as CategoryConfig
const place = (id: string, name: string, supervision: unknown, over: Record<string, unknown> = {}) => ({ id, name, category: 'eats', status: 'approved', details: { supervision }, ...over })

describe('a list an admin gave, kept', () => {
  it('is known by who made its watch', () => {
    expect(isPlaceListWatch({ createdBy: PLACE_LIST_CREATOR })).toBe(true)
    expect(isPlaceListWatch({ createdBy: 'admin@x.co' })).toBe(false)
    expect(isPlaceListWatch({ createdBy: null })).toBe(false)
  })

  it('two names are one place’s when they’re the same, or one starts the other', () => {
    expect(sameListName('Made-up Grill', 'Made-Up Grill')).toBe(true)
    expect(sameListName('Made-up Grill', 'Made-up Grill & Bar')).toBe(true)
    expect(sameListName('Made-up Grill', 'Made-up Bakery')).toBe(false)
    // Too short to tell by.
    expect(sameListName('Bagel', 'Bagel King')).toBe(false)
  })

  it('a place the guide has by name isn’t looked up again, but another branch is', () => {
    const known = [{ name: 'Made-up Pizza', address: '10 Elm St' }]
    expect(knownByName({ name: 'Made-up Pizza', address: '10 Elm Street' }, known)).toBe(true)
    expect(knownByName({ name: 'Made-up Pizza' }, known)).toBe(true)
    expect(knownByName({ name: 'Made-up Pizza', address: '99 Oak Ave' }, known)).toBe(false)
    expect(knownByName({ name: 'Made-up Deli', address: '10 Elm St' }, known)).toBe(false)
  })

  it('says its certifier by the page’s hechsher field, whatever the page or field is called', () => {
    expect(saysCertifier({ supervision: ['Made-up Vaad'] }, eats, 'Made-up Vaad')).toBe(true)
    expect(saysCertifier({ supervision: ['Other Vaad'] }, eats, 'Made-up Vaad')).toBe(false)
    expect(saysCertifier({ supervision: ['Made-up Vaad'] }, shuls, 'Made-up Vaad')).toBe(false)
    // A certifier that isn't one of the page's choices is nobody's.
    expect(saysCertifier({ supervision: ['Made-up Vaad'] }, eats, 'Unheard-of Vaad')).toBe(false)
  })
})

describe('how the guide stands with a list', () => {
  const list = [{ name: 'Made-up Grill' }, { name: 'Made-up Bakery & Cafe' }]

  it('a place that says its certifier and is on it agrees; one no name on it could be has left', () => {
    const rows = [place('a', 'Made-up Grill', ['Made-up Vaad']), place('b', 'Made-up Bakery', ['Made-up Vaad']), place('c', 'Made-up Deli', ['Made-up Vaad', 'Other Vaad'])]
    const s = listStanding('Made-up Vaad', list, rows, [shuls, eats])
    expect(s.says.map((l) => l.id)).toEqual(['a', 'b', 'c'])
    expect(s.agree).toEqual(['a', 'b'])
    expect(s.gone.map((g) => g.listing.id)).toEqual(['c'])
    // Approving leaves the listing without it, the other hechsher kept.
    expect(s.gone[0].details).toEqual({ supervision: ['Other Vaad'] })
    expect(s.gone[0].left).toEqual(['Other Vaad'])
  })

  it('leaves alone a place with another certifier, one not live, and one whose name is too short to tell', () => {
    const rows = [place('a', 'Made-up Deli', ['Other Vaad']), place('b', 'Made-up Sushi', ['Made-up Vaad'], { status: 'archived' }), place('c', 'Made', ['Made-up Vaad'])]
    const s = listStanding('Made-up Vaad', list, rows, [eats])
    expect(s.gone).toEqual([])
    // "Made" may be one of them: neither agreed with nor said to have left.
    expect(s.says.map((l) => l.id)).toEqual(['c'])
    expect(s.agree).toEqual([])
  })

  it('a hechsher kept as one choice is left empty, not as a list', () => {
    const s = listStanding('Made-up Vaad', list, [place('a', 'Made-up Deli', 'Made-up Vaad')], [eats])
    expect(s.gone[0].details).toEqual({ supervision: '' })
    expect(s.gone[0].left).toEqual([])
  })

  it('a card is keyed by what it proposes, so one turned down isn’t filed again until the hechshers change', () => {
    const before = listStanding('Made-up Vaad', list, [place('a', 'Made-up Deli', ['Made-up Vaad'])], [eats]).gone[0].key
    const same = listStanding('Made-up Vaad', list, [place('a', 'Made-up Deli', ['Made-up Vaad'])], [eats]).gone[0].key
    const changed = listStanding('Made-up Vaad', list, [place('a', 'Made-up Deli', ['Made-up Vaad', 'Other Vaad'])], [eats]).gone[0].key
    expect(same).toBe(before)
    expect(changed).not.toBe(before)
    expect(listGoneFiled({ listGone: { list: 'https://vaad.example/list', key: before } })).toEqual({ list: 'https://vaad.example/list', key: before })
    expect(listGoneFiled({ draft: { given: 'https://vaad.example/list' } })).toBeNull()
  })

  it('most of its places gone at once is the page changing, not the certifier', () => {
    expect(tooManyGone(10, 6)).toBe(true)
    expect(tooManyGone(10, 5)).toBe(false)
    // A short list: one of two leaving is one leaving.
    expect(tooManyGone(2, 1)).toBe(false)
    expect(tooManyGone(3, 3)).toBe(false)
  })

  it('the card says what the list lacks and what each button does', () => {
    const [stays] = listStanding('Made-up Vaad', list, [place('a', 'Made-up Deli', ['Made-up Vaad', 'Other Vaad'])], [eats]).gone
    const note = listGoneNote(stays, 'Made-up Vaad', 'https://vaad.example/list')
    expect(note).toContain('Made-up Vaad’s list of the places it certifies no longer has this place by this name: https://vaad.example/list')
    expect(note).toContain('Approving takes Made-up Vaad off; Other Vaad stays. Rejecting keeps Made-up Vaad.')
    const [none] = listStanding('Made-up Vaad', list, [place('a', 'Made-up Deli', ['Made-up Vaad'])], [eats]).gone
    expect(listGoneNote(none, 'Made-up Vaad', 'https://vaad.example/list')).toContain('leaves it with no hechsher named: edit in the right one first')
  })
})
