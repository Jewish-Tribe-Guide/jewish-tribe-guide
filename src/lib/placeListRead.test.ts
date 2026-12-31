import { describe, it, expect, vi } from 'vitest'
import { mergeListReads, LIST_PROMPT, listPlacesAbout, looksLikeList, readPlaceList } from './placeListRead'

// Made-up places and a made-up agency throughout.
const answer = (places: unknown[], extra: Record<string, unknown> = {}) =>
  vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ places, stated_count: null, heading_at_end: '', ...extra }) } }] }), { status: 200 })) as unknown as typeof fetch
const page = `Made-up Vaad: places under our supervision.
Restaurants
Made-up Grill, 12 Elm St, Made-up City. Meat.
Made-up Dairy Bar, 4 Oak Ave, Made-up City. Dairy.
Shul kitchens
Congregation Made-up kitchen, 9 Pine Rd.
No longer certified
Old Made-up Deli, 77 Ash Ln.`

describe('a list of places, read off its page', () => {
  it('keeps the places the page names, with Meat or Dairy only as its words say', async () => {
    const fetchImpl = answer([
      { name: 'Made-up Grill', address: '12 Elm St', city: 'Made-up City', notes: 'Meat', food_types: ['Meat'] },
      // The reader's own answer against the list's words is never kept.
      { name: 'Made-up Dairy Bar', address: '4 Oak Ave', city: 'Made-up City', notes: 'Dairy', food_types: ['Meat'] },
    ])
    const got = await readPlaceList('Made-up Vaad', 'https://vaad.example/list', page, { apiKey: 'k', fetchImpl })
    expect(got.places.map((p) => [p.name, p.food_types])).toEqual([['Made-up Grill', ['Meat']], ['Made-up Dairy Bar', []]])
    expect(got).toMatchObject({ whole: true, leftOut: 0, notOnPage: 0 })
  })

  it('drops a name the page’s words don’t have: the reader never supplies a place', async () => {
    const got = await readPlaceList('Made-up Vaad', 'https://vaad.example/list', page, { apiKey: 'k', fetchImpl: answer([{ name: 'Made-up Grill' }, { name: 'A Place It Knows Of' }]) })
    expect(got.places.map((p) => p.name)).toEqual(['Made-up Grill'])
    expect(got.notOnPage).toBe(1)
  })

  it('leaves out a place no longer certified, and a kitchen for its own people', async () => {
    const got = await readPlaceList('Made-up Vaad', 'https://vaad.example/list', page, {
      apiKey: 'k',
      fetchImpl: answer([{ name: 'Made-up Grill' }, { name: 'Old Made-up Deli', still_certified: false }, { name: 'Congregation Made-up kitchen', own_people_only: true }]),
    })
    expect(got.places.map((p) => p.name)).toEqual(['Made-up Grill'])
    expect(got.leftOut).toBe(2)
  })

  it('leaves out a shop the page says only sells some kosher food, in the page’s own words', async () => {
    const community = 'Kosher in Made-up City\nMade-up Bagels, 1 Main St\nBig Mart carries a small kosher section\nCorner Mart, 9 Elm St\nTotal Mart\nKosher bakery and deli'
    const got = await readPlaceList('Congregation Made-up', 'https://shul.example/kosher', community, {
      apiKey: 'k',
      fetchImpl: answer([
        { name: 'Made-up Bagels' },
        { name: 'Big Mart', only_carries: true, only_carries_quote: 'carries a small kosher section' },
        // Said by the reader and not by the page: kept.
        { name: 'Corner Mart', only_carries: true, only_carries_quote: 'is not certified' },
        { name: 'Total Mart', only_carries: false, all_kosher: false },
      ]),
    })
    expect(got.places.map((p) => p.name)).toEqual(['Made-up Bagels', 'Corner Mart', 'Total Mart'])
    // Never lost without a word: the admin is told its name.
    expect(got.leftOutNames).toEqual(['Big Mart'])
    expect(got.namedNotToGo).toEqual(['Big Mart'])
  })

  it('a chain with one branch left out and one kept still says which was left out', () => {
    const side = { whole: true, leftOut: 1, notOnPage: 0, leftOutNames: ['Total Mart'], namedNotToGo: ['Total Mart'], notToGoRows: [{ name: 'Total Mart', address: '9 Elm St' }] }
    const got = mergeListReads({ ...side, places: [{ name: 'Total Mart', address: '700 Oak Ave' }] }, { ...side, places: [{ name: 'Total Mart', address: '700 Oak Ave' }] })
    expect(got.notToGoRows).toEqual([{ name: 'Total Mart', address: '9 Elm St' }])
    // The branch both readings kept isn't in doubt for the other's sake.
    expect(got.places[0].toGoUnsure).toBeUndefined()
  })

  it('asks of each place whether it is certified, or only sells some kosher food', () => {
    expect(LIST_PROMPT).toContain('only_carries')
    expect(LIST_PROMPT).toContain('Store Bakeries')
  })

  it('a reading that fails gives no places and says it isn’t the whole list', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 500 })) as unknown as typeof fetch
    expect(await readPlaceList('Made-up Vaad', 'https://vaad.example/list', page, { apiKey: 'k', fetchImpl })).toMatchObject({ places: [], whole: false })
  })

  it('tells the reader never to add a place the text doesn’t name', () => {
    expect(LIST_PROMPT).toContain("Never add a place the text doesn't name")
    expect(LIST_PROMPT).toContain('"Meat", "Dairy", "Parve"')
  })
})

describe('a list or one place’s own site', () => {
  it('a page with many street addresses is a list; a place with a few branches isn’t', () => {
    const many = Array.from({ length: 9 }, (_, i) => `Made-up Place ${i}, ${10 + i} Elm Street, Made-up City`).join('\n')
    expect(looksLikeList(many)).toBe(true)
    expect(looksLikeList('Visit us at 12 Elm St, 40 Oak Avenue or 7 N Pine Rd. Call 215-555-0100. Open since 1987.')).toBe(false)
    // The same address said over and over is one address.
    expect(looksLikeList(Array.from({ length: 20 }, () => 'Find us at 12 Elm St.').join(' '))).toBe(false)
  })

  // Dec 24: the Vaad of the Five Towns' list gives each place's name, town
  // and Meat, Dairy or Parve, and no street, so the Add box took the whole
  // page for one place and asked "which page is it for?".
  const TOWNS = ['Elmtown', 'Oakville', 'Pine Hollow']
  const KINDS = ['Meat Restaurant', 'Dairy Pizza', 'Parve Caterer', 'Meat Dairy Parve Supermarket']
  const rows = (n: number) => Array.from({ length: n }, (_, i) => `Call\nMade-up Place ${String.fromCharCode(65 + i)} ${TOWNS[i % 3]} ${KINDS[i % 4]}`).join('\n')

  it('a certifier’s page of names and towns, each said to be Meat, Dairy or Parve, is a list with no street on it', () => {
    const page = `Establishments\nStores and caterers under the Made-up Vaad’s supervision.\n${rows(40)}`
    expect(looksLikeList(page)).toBe(true)
    expect(listPlacesAbout(page)).toBe(40)
    // Too few to be a list: a handful of rows is a place's own page.
    expect(looksLikeList(rows(5))).toBe(false)
  })

  it('a restaurant’s own site is not one: its three branches, its menu’s dairy dishes and prices, its own line on supervision', () => {
    const site = [
      'Made-up Pizza',
      'Three locations: Elmtown, Oakville and Pine Hollow',
      'Made-up Pizza Elmtown Dairy Pizza',
      'Made-up Pizza Oakville Dairy Pizza',
      'Made-up Pizza Pine Hollow Dairy Pizza',
      'Our menu',
      'Dairy',
      'Dairy Entrees',
      // A dish with its price; a heading; a sentence; the word in passing.
      ...Array.from({ length: 20 }, (_, i) => `Made-up Pie ${i} Dairy $${12 + i}.95`),
      ...Array.from({ length: 20 }, (_, i) => `Dairy Special ${i}`),
      ...Array.from({ length: 20 }, (_, i) => `Our Pie ${i} is Dairy.`),
      ...Array.from({ length: 20 }, (_, i) => `Slice number ${i}, dairy`),
      'We are a dairy restaurant under the supervision of the Made-up Vaad. All our meat substitutes are parve.',
    ].join('\n')
    expect(looksLikeList(site)).toBe(false)
  })

  it('one place named twice on a list counts once', () => {
    expect(listPlacesAbout(`${rows(14)}\n${rows(14)}`)).toBe(14)
  })
})

describe('two readings of one list, as one', () => {
  // Minneapolis, Dec 31: a chain's branches written alike were one row, and the second was lost.
  it('two branches under one name are two places, by their street numbers; one written two ways, or once without its address, is one', async () => {
    const { mergeListReads } = await import('./placeListRead')
    const a = { places: [{ name: 'Made-up Doughnuts', address: '5003 Elm Blvd' }, { name: 'Made-up Doughnuts', address: '904 West 36th St' }, { name: 'Made-up Grill' }], whole: true, leftOut: 0, notOnPage: 0 }
    const b = { places: [{ name: 'Made-up Doughnuts', address: '5003 Elm Boulevard' }, { name: 'Made-up Doughnuts', address: '904 W 36th Street' }, { name: 'Made-up Grill', address: '4 Oak Ave' }], whole: true, leftOut: 0, notOnPage: 0 }
    const got = mergeListReads(a as never, b as never)
    expect(got.places.map((p) => `${p.name} ${p.address}`)).toEqual(['Made-up Doughnuts 5003 Elm Blvd', 'Made-up Doughnuts 904 West 36th St', 'Made-up Grill 4 Oak Ave'])
  })

  it('keeps every place either gave, and fills what one left blank from the other', async () => {
    const { mergeListReads } = await import('./placeListRead')
    const a = { places: [{ name: 'Made-up Grill', address: '4 Oak Ave', phone: '' }, { name: 'Elm Street Bagels' }], whole: false, leftOut: 2, notOnPage: 0 }
    const b = { places: [{ name: 'Made-up Grill', phone: '555-201-1000', food_types: ['Meat'] }, { name: 'Café Olé' }], whole: true, leftOut: 0, notOnPage: 0 }
    const got = mergeListReads(a as never, b as never)
    expect(got.places).toEqual([{ name: 'Made-up Grill', address: '4 Oak Ave', phone: '555-201-1000', food_types: ['Meat'] }, { name: 'Elm Street Bagels' }, { name: 'Café Olé' }])
    expect([got.whole, got.leftOut]).toEqual([true, 0])
  })
})

// Washington, Dec 26: a camp and a produce distributor, kept by one reading of two.
describe('two readings that disagree on whether a row is a place to go', () => {
  it('keep it, and say it is in doubt; one both kept is in none', async () => {
    const { mergeListReads } = await import('./placeListRead')
    const a = { places: [{ name: 'Made-up Camp' }, { name: 'Elm Street Bagels' }], whole: true, leftOut: 0, notOnPage: 0, leftOutNames: [], namedNotToGo: [] }
    const b = { places: [{ name: 'Elm Street Bagels' }], whole: true, leftOut: 1, notOnPage: 0, leftOutNames: ['Made-up Camp'], namedNotToGo: ['Made-up Camp'], notToGoRows: [{ name: 'Made-up Camp' }] }
    const got = mergeListReads(a as never, b as never)
    expect(got.places.find((p) => p.name === 'Made-up Camp')?.toGoUnsure).toBe(true)
    expect(got.places.find((p) => p.name === 'Elm Street Bagels')?.toGoUnsure).toBeUndefined()
  })
})
