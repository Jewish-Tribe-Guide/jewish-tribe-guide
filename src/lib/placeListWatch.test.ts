import { describe, expect, it } from 'vitest'
import type { CategoryConfig } from './categories'
import { namesCertifiers, waitingNamedOnList, typeChoices, listAdds, listAddNote, anothersToSay, refusedChange, refusedNew, rowCerts, stillLinked, withListLinks, isPlaceListWatch, knownByName, listGoneFiled, listGoneNote, listStanding, PLACE_LIST_CREATOR, sameListName, saysCertifier, tooManyGone } from './placeListWatch'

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
    expect(knownByName({ name: 'Oak Deli', address: '10 Elm St' }, known)).toBe(false)
  })

  // Measured on a real list against its own reader, Dec 25: by name alone,
  // 16 places the guide had were called new.
  it('a place under another spelling or a shorter name is the same one by its phone, or by its street number', () => {
    const guide = [{ name: 'Made-up Mediterranean Grille', address: '9311 Elm Rd, Elmtown', phone: '(555) 613-6110' }, { name: "Mama's Vegetarian Falafel", address: '18 S 20th St', phone: '555-751-0477' }]
    // A misspelling, and a street number one door off: the phone says so.
    expect(knownByName({ name: 'Made-up Mediterranian Grille', address: '9313 Elm Rd', phone: '555.613.6110' }, guide)).toBe(true)
    // No phone on the list: the same street number, one name within the other.
    expect(knownByName({ name: 'Mama’s Falafel', address: '18 S 20th St' }, guide)).toBe(true)
    // A shared phone isn't enough between names with nothing in common (a counter inside a shop).
    expect(knownByName({ name: 'Elm Sushi', address: '1 Far Rd', phone: '555-613-6110' }, guide)).toBe(false)
    // Nor a shared street number.
    expect(knownByName({ name: 'Elm Sushi', address: '18 S 20th St' }, guide)).toBe(false)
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

  // A page that is a guide too (listGuide.ts): it names the place, and not as its owner's.
  it('a place its page doesn’t say the owner certifies is neither confirmed, nor gone, nor given the certifier', () => {
    const unsaid = [{ name: 'Made-up Grill', unsaid: true }]
    const s = listStanding('Made-up Vaad', unsaid, [place('a', 'Made-up Grill', ['Made-up Vaad'])], [eats])
    expect([s.agree, s.gone]).toEqual([[], []])
    expect(listAdds('Made-up Vaad', unsaid, [place('b', 'Made-up Grill', [])], [eats])).toEqual([])
    const waiting = [{ id: 'w', payload: { name: 'Made-up Grill', category: 'eats', details: {}, draft: { sources: {}, look: [] } } }]
    expect(waitingNamedOnList('Made-up Vaad', 'https://vaad.example/list', unsaid, waiting as never, [eats])).toEqual([])
    expect(waitingNamedOnList('Made-up Vaad', 'https://vaad.example/list', [{ name: 'Made-up Grill' }], waiting as never, [eats])).toHaveLength(1)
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

// The rehearsal, Dec 24: three restaurants given by name were waiting in
// To do when their certifier's list was given, and the list passed them
// over. Made-up places in the same shapes.
describe('a place already waiting that the list names', () => {
  const page = { id: 'eats', label: 'Eats', pluralLabel: 'Eats', active: true, detailFields: [{ key: 'supervision', type: 'select', label: 'Supervision', holds: 'hechsher', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }] }, { key: 't', type: 'select', label: 'Food Type', options: [{ value: 'Meat', label: 'Meat' }, { value: 'Dairy', label: 'Dairy' }] }] } as unknown as CategoryConfig
  const draft = (id: string, name: string, details: Record<string, unknown> = {}, address = '') => ({
    id,
    note: 'as it was sent',
    payload: { category: 'eats', name, address, details, draft: { given: name, sources: { address: { from: 'google' } }, look: [{ key: 'supervision', label: 'Supervision', why: 'Its site names no certifier', kind: 'blank' }, { key: 't', label: 'Food Type', why: 'Its site doesn’t say', kind: 'blank' }, { key: 'site', label: 'Website', why: 'It wouldn’t open', kind: 'doubt' }] } },
  })
  const list = [{ name: 'Made-up Grill', food_types: ['Meat'] }, { name: 'Made-up Pizza', food_types: [] }, { name: 'Made-up Chain', address: '5 Elm St' }]
  const run = (waiting: ReturnType<typeof draft>[]) => waitingNamedOnList('Made-up Vaad', 'https://vaad.example/list', list, waiting, [page, shuls])

  it('gets the list’s certifier and its Meat or Dairy, marked as the list’s, and they’re no longer blanks to look at', () => {
    const [got] = run([draft('s1', 'Made-up Grill (Elmtown)')])
    const p = got.payload as { details: Record<string, unknown>; draft: { sources: Record<string, unknown>; look: { key: string }[] } }
    expect(p.details).toEqual({ supervision: 'Made-up Vaad', t: 'Meat' })
    expect(p.draft.sources).toEqual({ address: { from: 'google' }, supervision: { from: 'list', url: 'https://vaad.example/list' }, t: { from: 'list', url: 'https://vaad.example/list' } })
    // What isn't the list's to say stays to look at.
    expect(p.draft.look.map((l) => l.key)).toEqual(['site'])
    expect(got).toMatchObject({ id: 's1', note: 'as it was sent' })
  })

  it('a fact the draft has is left as it is; with nothing to gain it isn’t touched', () => {
    const [got] = run([draft('s2', 'Made-up Grill', { supervision: 'Made-up Vaad', t: 'Dairy' }), draft('s3', 'Made-up Pizza')])
    // s2 has both already. s3 gains the certifier; the list says no Meat or Dairy of it.
    expect(got.id).toBe('s3')
    expect((got.payload as { details: Record<string, unknown> }).details).toEqual({ supervision: 'Made-up Vaad' })
  })

  it('a place the list doesn’t name, another branch, or one on a page with no hechsher is left alone', () => {
    expect(run([draft('s4', 'Made-up Deli'), draft('s5', 'Made-up Chain', {}, '9 Oak St'), { ...draft('s6', 'Made-up Grill'), payload: { category: 'shuls', name: 'Made-up Grill', details: {} } } as never])).toEqual([])
  })
})

// What Keystone-K's own reader called an update: for any certifier's list
// (Dec 25), so that reader can go.
describe('a place the list names that doesn’t say its certifier', () => {
  const typed = { ...eats, detailFields: [...eats.detailFields, { key: 't', type: 'select', label: 'Type', options: [{ value: 'Meat', label: 'Meat' }, { value: 'Dairy', label: 'Dairy' }] }] } as unknown as CategoryConfig
  const list = [{ name: 'Made-up Grill', address: '4 Oak Ave', food_types: ['Meat'] }, { name: 'Elm Street Bagels', address: '9 Elm St' }]

  it('is given the certifier, kept beside one it has, and the list’s Meat or Dairy where it has none', () => {
    const rows = [
      place('1', 'Made-up Grill', [], { address: '4 Oak Ave, Elmtown' }),
      place('2', 'Elm Street Bagels', ['Other Vaad'], { address: '9 Elm St, Elmtown', details: { supervision: ['Other Vaad'], t: 'Dairy' } }),
      place('3', 'Made-up Deli', [], { address: '1 Ash Rd' }),
      place('4', 'Made-up Grill', ['Made-up Vaad'], { address: '4 Oak Ave' }),
    ]
    const adds = listAdds('Made-up Vaad', list, rows, [shuls, typed])
    expect(adds.map((a) => [a.listing.id, a.details.supervision, a.details.t, a.type, a.key])).toEqual([
      ['1', ['Made-up Vaad'], 'Meat', 'Meat', 'add:1:Made-up Vaad'],
      // Its own Dairy stays: the list says nothing of it.
      ['2', ['Other Vaad', 'Made-up Vaad'], 'Dairy', null, 'add:2:Made-up Vaad'],
      // It says the certifier already and has no Meat or Dairy: only that.
      ['4', ['Made-up Vaad'], 'Meat', 'Meat', 'type:4:Meat'],
    ])
    expect(listAddNote(adds[2], 'Made-up Vaad', 'https://vaad.example/list')).toContain('Approving sets Meat.')
    expect(listAddNote(adds[0], 'Made-up Vaad', 'https://vaad.example/list')).toContain('Approving adds Made-up Vaad, and Meat.')
  })

  // Dec 30: Keystone-K's own reader raised a place the list called Dairy
  // and the guide called Meat. The one reader raised it only where the
  // guide said nothing, so a place that changed over was never said.
  it('says the list’s Meat or Dairy where the guide says another, and not where the guide’s several include it', () => {
    const rows = [
      place('1', 'Made-up Grill', ['Made-up Vaad'], { address: '4 Oak Ave', details: { supervision: ['Made-up Vaad'], t: 'Dairy' } }),
      place('2', 'Made-up Grill', ['Made-up Vaad'], { address: '4 Oak Ave', details: { supervision: ['Made-up Vaad'], t: ['Dairy'] } }),
      place('3', 'Made-up Grill', ['Made-up Vaad'], { address: '4 Oak Ave', details: { supervision: ['Made-up Vaad'], t: ['Meat', 'Dairy'] } }),
      place('4', 'Made-up Grill', ['Made-up Vaad'], { address: '4 Oak Ave', details: { supervision: ['Made-up Vaad'], t: 'Meat' } }),
    ]
    const adds = listAdds('Made-up Vaad', list, rows, [shuls, typed])
    // As the listing keeps it: a word stays a word, a list a list.
    expect(adds.map((a) => [a.listing.id, a.details.t, a.was, a.only, a.key])).toEqual([
      ['1', 'Meat', ['Dairy'], 'type', 'type:1:Meat'],
      ['2', ['Meat'], ['Dairy'], 'type', 'type:2:Meat'],
    ])
    const note = listAddNote(adds[0], 'Made-up Vaad', 'https://vaad.example/list')
    expect(note).toContain('Made-up Vaad’s list says this place is Meat, and the guide says Dairy: https://vaad.example/list')
    expect(note).toContain('Approving changes it to Meat. Rejecting leaves it as it is, and it isn’t asked again.')
    // Turned down once, it isn't asked again (the run leaves these out).
    expect(refusedChange(rows[0], adds[0].details, [{ operation: 'update', targetId: '1', payload: { details: { supervision: ['Made-up Vaad'], t: 'Meat' } } }])).toBe(true)
  })

  // Dec 30: a row that named two or three said nothing, since the reader
  // gave one type a place. 17 of Keystone-K's 51 rows name several.
  it('a place the list calls several is given each, where the page’s field holds several; a field of one choice is left alone', () => {
    const several = { ...eats, detailFields: [...eats.detailFields, { key: 't', type: 'select', label: 'Type', multiSelect: true, options: [{ value: 'Meat', label: 'Meat' }, { value: 'Dairy', label: 'Dairy' }, { value: 'Parve', label: 'Parve' }] }] } as unknown as CategoryConfig
    const both = [{ name: 'Made-up Grill', address: '4 Oak Ave', food_types: ['Meat', 'Parve'] }]
    const has = (id: string, t: unknown) => place(id, 'Made-up Grill', ['Made-up Vaad'], { address: '4 Oak Ave', details: { supervision: ['Made-up Vaad'], ...(t === undefined ? {} : { t }) } })
    const adds = listAdds('Made-up Vaad', both, [has('1', undefined), has('2', ['Meat']), has('3', ['Meat', 'Parve']), has('4', ['Meat', 'Dairy', 'Parve']), has('5', ['Dairy'])], [shuls, several])
    expect(adds.map((a) => [a.listing.id, a.details.t, a.was, a.type, a.key])).toEqual([
      ['1', ['Meat', 'Parve'], undefined, 'Meat, Parve', 'type:1:Meat+Parve'],
      // The list says one the guide lacks: the list's, whole.
      ['2', ['Meat', 'Parve'], ['Meat'], 'Meat, Parve', 'type:2:Meat+Parve'],
      // 3 says the same, and 4 says every one the list does and more: no card.
      ['5', ['Meat', 'Parve'], ['Dairy'], 'Meat, Parve', 'type:5:Meat+Parve'],
    ])
    expect(listAddNote(adds[1], 'Made-up Vaad', 'https://vaad.example/list')).toContain('says this place is Meat, Parve, and the guide says Meat:')
    // `typed` holds one choice: two can't be put in it, so nothing is said.
    expect(listAdds('Made-up Vaad', [{ name: 'Made-up Grill', address: '4 Oak Ave', food_types: ['Meat', 'Dairy'] }], [has('1', undefined)], [shuls, typed])).toEqual([])
    // A type the field has no choice for (typed has no Parve): nothing, not half of it.
    expect(typeChoices(typed.detailFields.find((f) => f.key === 't'), ['Parve'])).toEqual([])
    expect(typeChoices(several.detailFields.find((f) => f.key === 't'), ['meat', 'Parve'])).toEqual(['Meat', 'Parve'])
  })

  it('a field that holds one choice as a word, not a list, takes the certifier as a word', () => {
    const [a] = listAdds('Made-up Vaad', list, [place('1', 'Made-up Grill', '', { address: '4 Oak Ave' })], [eats])
    expect(a.details.supervision).toBe('Made-up Vaad')
  })

  it('another branch at another street number, a place not approved, and a page with no such certifier are left alone', () => {
    expect(listAdds('Made-up Vaad', list, [place('1', 'Made-up Grill', [], { address: '77 Far Rd' }), place('2', 'Elm Street Bagels', [], { status: 'archived' })], [eats])).toEqual([])
    expect(listAdds('Unknown Council', list, [place('1', 'Made-up Grill', [], { address: '4 Oak Ave' })], [eats])).toEqual([])
  })
})

describe('the list’s own page for a place', () => {
  const html = '<a href="/kosher/made-up-grill/">Made-up Grill</a> <a href="/kosher/elm-ice-oak-ave/">Elm Ice – Oak Ave.</a> <a href="/kosher/elm-ice-ash-plaza/">Elm Ice – Ash Plaza</a> <a href="https://elsewhere.example/x">Made-up Deli</a> <a href="/list">Made-up Bakery</a>'
  it('each place gets the page its own name links to: a branch its own, never another site’s or the list itself', () => {
    const got = withListLinks([{ name: 'Made-up Grill' }, { name: 'Elm Ice – Ash Plaza' }, { name: 'Elm Ice – Oak Ave.' }, { name: 'Made-up Deli' }, { name: 'Made-up Bakery' }, { name: 'Unlinked Cafe' }], html, 'https://vaad.example/list')
    expect(got.map((p) => p.link?.replace('https://vaad.example', ''))).toEqual(['/kosher/made-up-grill/', '/kosher/elm-ice-ash-plaza/', '/kosher/elm-ice-oak-ave/', undefined, undefined, undefined])
  })

  it('a name the reader gave without what the page adds in brackets still gets its one link', () => {
    const page = '<a href="/kosher/elm-twisters/">Elm Twisters Pretzel Factory (plain pretzels only)</a> <a href="/kosher/elm-ice-oak/">Elm Ice – Oak Ave.</a> <a href="/kosher/elm-ice-ash/">Elm Ice – Ash Plaza</a>'
    const got = withListLinks([{ name: 'Elm Twisters Pretzel Factory' }, { name: 'Elm Ice' }], page, 'https://vaad.example/list')
    // Two links begin with "Elm Ice": neither is taken.
    expect(got.map((p) => p.link?.replace('https://vaad.example', ''))).toEqual(['/kosher/elm-twisters/', undefined])
  })

  it('a guide place that holds that page in any of its fields is that place, whatever either is called', () => {
    const guide = [{ name: 'NY Bagel & Deli Shop', address: '1120 Ash St', details: { anything: 'https://www.vaad.example/kosher/new-york-bagel/?x=1' } }]
    expect(knownByName({ name: 'New York Bagel', link: 'https://vaad.example/kosher/new-york-bagel' }, guide)).toBe(true)
    expect(knownByName({ name: 'New York Bagel', link: 'https://vaad.example/kosher/other' }, guide)).toBe(false)
  })

})

describe('a place whose own page on the list is still linked from it', () => {
  it('hasn’t left, whatever the reader made of its name; one with no such link, or another list’s, is told by its name as before', () => {
    const page = '<a href="/kosher/elm-twisters/">Elm Twisters Pretzel Factory (plain pretzels only)</a> <a href="/list">Establishments</a>'
    const rows = [
      place('1', 'Elm Twisters Bakery', ['Made-up Vaad'], { details: { supervision: ['Made-up Vaad'], cert: 'https://www.vaad.example/kosher/elm-twisters' } }),
      place('2', 'Made-up Deli', ['Made-up Vaad'], { details: { supervision: ['Made-up Vaad'], cert: 'https://vaad.example/kosher/made-up-deli/' } }),
      place('3', 'Made-up Grill', ['Made-up Vaad'], { details: { supervision: ['Made-up Vaad'], cert: 'https://vaad.example/list' } }),
    ]
    expect([...stillLinked(rows, page, 'https://vaad.example/list')]).toEqual(['1'])
  })
})

// Moving a list from one reader to another must not ask again what an
// admin turned down under the first (live, Dec 25: six things).
describe('what an admin has turned down, whoever asked', () => {
  const grill = place('1', 'Made-up Grill', ['Made-up Vaad'])
  it('a new place refused as new isn’t new again, by which place it is', () => {
    const refused = [{ operation: 'create', targetId: null, payload: { name: 'Made-up Dining at Elm College', address: '39 Elm St', details: {} } }]
    expect(refusedNew({ name: 'Made-up Dining at Elm College', address: '39 Elm Street' }, refused)).toBe(true)
    expect(refusedNew({ name: 'Elm Street Bagels' }, refused)).toBe(false)
    // Refused as a change to a listing is not refused as a new place.
    expect(refusedNew({ name: 'Made-up Grill' }, [{ operation: 'update', targetId: '1', payload: { name: 'Made-up Grill' } }])).toBe(false)
  })

  it('a hechsher taken off: refused as that change, or as the listing’s removal; another listing’s, or another change, is not', () => {
    const off = { supervision: [] }
    expect(refusedChange(grill, off, [{ operation: 'delete', targetId: '1', payload: null }], true)).toBe(true)
    expect(refusedChange(grill, off, [{ operation: 'update', targetId: '1', payload: { details: { supervision: [] } } }], true)).toBe(true)
    expect(refusedChange(grill, off, [{ operation: 'delete', targetId: '2', payload: null }], true)).toBe(false)
    expect(refusedChange(grill, off, [{ operation: 'update', targetId: '1', payload: { details: { supervision: ['Made-up Vaad', 'Other Vaad'] } } }], true)).toBe(false)
    // A refused removal says nothing of a certifier to add.
    expect(refusedChange(place('3', 'Made-up Deli', []), { supervision: ['Made-up Vaad'] }, [{ operation: 'delete', targetId: '3', payload: null }])).toBe(false)
  })
})

// A list that names a certifier for each place (Mekor Habracha's, of the
// IKC's places and the rest of the town's): whole about its own, a
// mention of the others (docs/design.md).
describe('a list that names a certifier for each place', () => {
  const options = [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }, { value: 'Other Vaad', label: 'Other Vaad' }, { value: 'Third-K', label: 'Third-K' }]
  const three = { ...eats, detailFields: [{ ...eats.detailFields[0], options }] } as unknown as CategoryConfig

  it('a row’s certifiers are the ones it names; with none named, the list’s own; one with a list of its own here is that list’s to say', () => {
    expect(rowCerts({}, 'Made-up Vaad', options)).toEqual(['Made-up Vaad'])
    expect(rowCerts({ agency: 'Other Vaad' }, 'Made-up Vaad', options)).toEqual(['Other Vaad'])
    expect(rowCerts({ agency: 'Made-up Vaad and Third K' }, 'Made-up Vaad', options)).toEqual(['Made-up Vaad', 'Third-K'])
    expect(rowCerts({ agency: 'Other Vaad, Third-K' }, 'Made-up Vaad', options, ['Third-K'])).toEqual(['Other Vaad'])
    expect(rowCerts({ agency: 'Somebody Unheard Of' }, 'Made-up Vaad', options)).toEqual([])
  })

  // Dev, Dec 25: a real run read no certifier for one bakery, and it was to be given the list's own.
  it('a row with no certifier read, on a list that names them, says nothing: not the list’s own, not confirmed, not gone', () => {
    // Most of its rows name one: a list that names them (namesCertifiers).
    const list = [{ name: 'Made-up Grill', agency: 'Made-up Vaad' }, { name: 'Ash Bakery', agency: 'Other Vaad' }, { name: 'Pine Deli', agency: 'Other Vaad' }, { name: 'Elm Street Bagels' }, { name: 'Oak Cafe', agency: '' }]
    const rows = [place('1', 'Made-up Grill', ['Made-up Vaad']), place('2', 'Elm Street Bagels', ['Other Vaad']), place('3', 'Oak Cafe', ['Made-up Vaad'])]
    expect(rowCerts({}, 'Made-up Vaad', options, [], true)).toEqual([])
    expect(listAdds('Made-up Vaad', list, rows, [three])).toEqual([])
    const s = listStanding('Made-up Vaad', list as never, rows, [three])
    expect([s.agree, s.gone]).toEqual([['1'], []])
  })

  it('a row named only under a certifier with a list of its own here is that list’s to say, the place included', () => {
    expect(anothersToSay({ agency: 'Third K' }, ['Third-K'])).toBe(true)
    expect(anothersToSay({ agency: 'Third-K, Other Vaad' }, ['Third-K'])).toBe(false)
    expect(anothersToSay({ agency: 'Other Vaad' }, ['Third-K'])).toBe(false)
    expect(anothersToSay({}, ['Third-K'])).toBe(false)
  })

  it('a place on the list under another certifier only doesn’t have the list’s own: a card to take it off', () => {
    const rows = [place('1', 'Made-up Grill', ['Made-up Vaad']), place('2', 'Elm Street Bagels', ['Made-up Vaad', 'Other Vaad'])]
    const s = listStanding('Made-up Vaad', [{ name: 'Made-up Grill', agency: 'Made-up Vaad' }, { name: 'Elm Street Bagels', agency: 'Other Vaad' }] as never, rows, [three])
    expect(s.agree).toEqual(['1'])
    expect(s.gone.map((g) => [g.listing.id, g.details.supervision])).toEqual([['2', ['Other Vaad']]])
  })

  it('another certifier it mentions can be added, never taken off; and not one with a list of its own', () => {
    const rows = [place('1', 'Made-up Grill', ['Made-up Vaad', 'Third-K']), place('2', 'Elm Street Bagels', [])]
    const list = [{ name: 'Made-up Grill', agency: 'Made-up Vaad' }, { name: 'Elm Street Bagels', agency: 'Other Vaad, Third-K' }]
    // Third-K, which the list doesn't say of the grill, stays on it: no card.
    expect(listAdds('Made-up Vaad', list, rows, [three]).map((a) => [a.listing.id, a.details.supervision, a.key])).toEqual([['2', ['Other Vaad', 'Third-K'], 'add:2:Other Vaad+Third-K']])
    expect(listAdds('Made-up Vaad', list, rows, [three], ['Third-K']).map((a) => [a.listing.id, a.details.supervision])).toEqual([['2', ['Other Vaad']]])
  })
})

// A supermarket named before its certifier's list was given (the third
// Five Towns rehearsal): on the page of shops, the list says its certifier
// and so that it is a kosher store.
describe('a waiting shop that the list names', () => {
  const shops = { id: 'shops', label: 'Shop', pluralLabel: 'Shops', active: true, detailFields: [{ key: 'isKosher', type: 'select', label: 'Kosher Store', options: [{ value: 'Kosher Store', label: 'Kosher Store' }, { value: 'Kosher Items', label: 'Kosher Items' }] }, { key: 'cert', type: 'select', label: 'Certification', holds: 'hechsher', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }], showIf: { field: 'isKosher', equals: 'Kosher Store' } }] } as unknown as CategoryConfig
  it('is given the certifier and the answer its field shows for; an answer it has already is kept', () => {
    const waiting = [{ id: 'w1', payload: { name: 'Made-up Glatt', category: 'shops', details: {} } }, { id: 'w2', payload: { name: 'Elm Market', category: 'shops', details: { isKosher: 'Kosher Items' } } }]
    const got = waitingNamedOnList('Made-up Vaad', 'https://vaad.example/list', [{ name: 'Made-up Glatt' }, { name: 'Elm Market' }], waiting, [shops])
    expect(got.map((w) => [w.id, (w.payload.details as Record<string, unknown>).cert, (w.payload.details as Record<string, unknown>).isKosher])).toEqual([['w1', 'Made-up Vaad', 'Kosher Store'], ['w2', 'Made-up Vaad', 'Kosher Items']])
  })
})

// Live, Dec 27: Keystone-K's first night on this reader confirmed 1 place of 38.
describe('one row read with a certifier of its own, on a list that names none', () => {
  const page = { id: 'food', label: 'Food', pluralLabel: 'Food', active: true, detailFields: [{ key: 'kosherCert', type: 'select', label: 'Kosher Certification', holds: 'hechsher', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }] }] } as never
  const listing = (id: string, name: string) => ({ id, name, category: 'food', status: 'approved', address: '', phone: '', anchor_id: 'c', distance: null, details: { kosherCert: ['Made-up Vaad'] } }) as never
  it('doesn’t silence the rest: every place the list names is still confirmed', () => {
    const rows = [{ name: 'Elm Street Bagels' }, { name: 'Oak Cafe' }, { name: 'Ash Bakery' }, { name: 'Made-up Water Ice', agency: 'Made-up Vaad' }]
    const got = listStanding('Made-up Vaad', rows, [listing('1', 'Elm Street Bagels'), listing('2', 'Oak Cafe'), listing('3', 'Made-up Water Ice')], [page])
    expect(got.agree.sort()).toEqual(['1', '2', '3'])
  })
  it('a list that names a certifier on most rows is still one that names them', () => {
    expect(namesCertifiers([{ agency: 'A' }, { agency: 'B' }, { agency: '' }])).toBe(true)
    expect(namesCertifiers([{ agency: 'A' }, {}, {}, {}])).toBe(false)
    // Its own name on each is no other certifier's.
    expect(namesCertifiers([{ agency: 'Elmtown Kosher' }, { agency: 'Elmtown Kosher' }, {}])).toBe(false)
  })
})
