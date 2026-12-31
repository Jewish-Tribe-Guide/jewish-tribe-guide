import { describe, it, expect, vi } from 'vitest'
import { draftList, listedShop, withCertifier } from './placeListDraft'
import type { DraftReach, DraftSubmission } from './placeDraftRun'
import type { CategoryConfig } from './categories'
import type { PlaceSync } from './googlePlaces'
import type { ListRead } from './placeListRead'

// Made-up places and a made-up certifier throughout.
const food = { id: 'restaurant', label: 'Food', pluralLabel: 'Food', active: true, detailFields: [{ key: 'website', type: 'url', label: 'Website' }, { key: 't', type: 'select', label: 'Type', options: [{ value: 'Meat', label: 'Meat' }, { value: 'Dairy', label: 'Dairy' }] }, { key: 'kosherCert', type: 'select', label: 'Kosher Certification', holds: 'hechsher', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }] }] } as unknown as CategoryConfig
const shuls = { id: 'synagogue', label: 'Synagogue', pluralLabel: 'Synagogues', active: true, detailFields: [{ key: 'minyanim', type: 'minyanim', label: 'Minyanim' }] } as unknown as CategoryConfig
const community = { region: 'Made-up City, PA', name: 'Made-up City', timezone: 'America/New_York', mapCenter: { lat: 40, lng: -75 } }
const g = (placeId: string, name: string, over: Partial<PlaceSync> = {}): PlaceSync & { placeId: string } => ({ placeId, name, hours: null, phone: null, address: `${placeId} Elm St, Made-up City, PA`, website: null, businessStatus: 'OPERATIONAL', description: null, types: ['bakery'], ...over })

function reach(places: (PlaceSync & { placeId: string })[], listed: ListRead['places'], over: Partial<DraftReach> = {}): DraftReach & { readList: () => Promise<ListRead> } {
  return {
    search: vi.fn(async (q: string) => places.filter((p) => q.toLowerCase().includes((p.name ?? '').toLowerCase())).map((p) => ({ placeId: p.placeId, name: p.name ?? '', address: p.address ?? '' }))),
    place: vi.fn(async (id) => places.find((p) => p.placeId === id) ?? null),
    open: vi.fn(async () => null),
    follow: vi.fn(async (u) => u),
    readPages: vi.fn(async () => ({ state: 'none' as const })),
    movement: vi.fn(),
    short: vi.fn(async () => ({ short: '', from: '', foodType: '', foodTypeQuote: '', foodTypeSaid: '' })),
    readList: vi.fn(async () => ({ places: listed, whole: true, leftOut: 0, notOnPage: 0 })),
    ...over,
  } as never
}
const list = { who: 'Made-up Vaad', url: 'https://vaad.example/list', page: { url: 'https://vaad.example/list', body: '<p>the list</p>' } }
const base = { community, categories: [shuls, food], listed: [], waiting: [] }
const forever = { quickAfter: Infinity, stopAfter: Infinity }

describe('a list given: each place on it, drafted', () => {
  it('files a draft for each place, on the page with a hechsher, its certifier from the list itself', async () => {
    const filed: DraftSubmission[] = []
    const r = reach([g('1', 'Made-up Bakery'), g('2', 'Made-up Grill', { types: ['restaurant'] })], [{ name: 'Made-up Bakery', address: '1 Elm St' }, { name: 'Made-up Grill', address: '2 Elm St', food_types: ['Meat'] }])
    const count = await draftList(list, base, r, { ...forever, file: async (d) => void filed.push(d) })
    expect(count).toMatchObject({ read: 2, drafted: 2, listed: 0, waiting: 0, notFound: 0, notFoundNames: [], notReached: 0, whole: true })
    expect(filed.map((d) => [d.name, d.category, d.details.kosherCert, d.details.t])).toEqual(expect.arrayContaining([['Made-up Bakery', 'restaurant', 'Made-up Vaad', undefined], ['Made-up Grill', 'restaurant', 'Made-up Vaad', 'Meat']]))
    const grill = filed.find((d) => d.name === 'Made-up Grill')!
    expect(grill.draft.sources.kosherCert).toEqual({ from: 'list', url: 'https://vaad.example/list' })
    expect(grill.draft.sources.t).toEqual({ from: 'list', url: 'https://vaad.example/list' })
    // Filed under the list, so the box can count what arrived from it.
    expect(grill.draft.given).toBe('https://vaad.example/list')
    expect(grill.source.from).toBe('Made-up Vaad’s list, which you gave')
    // Google was asked for the place where the list says it is.
    expect(r.search).toHaveBeenCalledWith('Made-up Grill, 2 Elm St Made-up City, PA')
  })

  // Providence, Dec 31: a certifier's page of what's in the area.
  it('a place its page doesn’t say the owner certifies is drafted with no certifier, and the admin is asked', async () => {
    const filed: DraftSubmission[] = []
    const r = reach([g('1', 'Made-up Bakery'), g('2', 'Made-up Grill')], [{ name: 'Made-up Bakery', address: '1 Elm St', unsaid: true }, { name: 'Made-up Grill', address: '2 Elm St' }])
    await draftList(list, base, r, { ...forever, file: async (d) => void filed.push(d) })
    const [bakery, grill] = ['Made-up Bakery', 'Made-up Grill'].map((n) => filed.find((d) => d.name === n)!)
    expect(bakery.details.kosherCert).toBeUndefined()
    expect(bakery.draft.look).toContainEqual(expect.objectContaining({ key: 'kosherCert', kind: 'doubt', why: 'Its list doesn’t say who certifies it' }))
    expect(bakery.source.from).toBe('A list you gave')
    expect(grill.details.kosherCert).toBe('Made-up Vaad')
  })

  it('leaves a place the guide has, one waiting, and one Google can’t find, and says how many of each', async () => {
    const filed: DraftSubmission[] = []
    const r = reach([g('1', 'Made-up Bakery'), g('2', 'Made-up Grill'), g('3', 'Made-up Deli')], [{ name: 'Made-up Bakery' }, { name: 'Made-up Grill' }, { name: 'Made-up Deli' }, { name: 'Nowhere Cafe' }])
    const count = await draftList(list, { ...base, listed: [{ id: 'l1', name: 'Made-up Bakery', placeId: '1' }], waiting: [{ id: 's1', name: 'Made-up Grill', placeId: '2' }] }, r, { ...forever, file: async (d) => void filed.push(d) })
    expect(count).toMatchObject({ read: 4, drafted: 1, listed: 1, waiting: 1, notFound: 1 })
    expect(filed.map((d) => d.name)).toEqual(['Made-up Deli'])
  })

  it('a place the list names twice is drafted once', async () => {
    const filed: DraftSubmission[] = []
    const r = reach([g('1', 'Made-up Bakery')], [{ name: 'Made-up Bakery' }, { name: 'Made-up Bakery', address: '1 Elm St' }])
    // Both are looked up at once; whichever is found second is left.
    const count = await draftList(list, base, { ...r, search: vi.fn(async () => [{ placeId: '1', name: 'Made-up Bakery', address: '' }]) }, { ...forever, file: async (d) => void filed.push(d) })
    expect(filed).toHaveLength(1)
    expect(count.drafted + count.waiting).toBe(2)
  })

  it('a certifier that isn’t one of the page’s choices is a thing to look at, never written', async () => {
    const filed: DraftSubmission[] = []
    await draftList({ ...list, who: 'Another Vaad' }, base, reach([g('1', 'Made-up Bakery')], [{ name: 'Made-up Bakery' }]), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed[0].details.kosherCert).toBeUndefined()
    expect(filed[0].draft.look).toContainEqual({ key: 'kosherCert', label: 'Kosher Certification', why: 'On Another Vaad’s list, which isn’t one of this page’s choices', kind: 'doubt' })
  })

  // Washington, Dec 26: a charity's bakery and its café, each on Maps at its own address, share a website.
  it('two places on Maps that share a website are two drafts', async () => {
    const filed: DraftSubmission[] = []
    const site = { website: 'https://sunflower.example/' }
    await draftList(list, base, reach([g('1', 'Made-up Sunflower Bakery', site), g('2', 'Cafe Made-up Sunflower', site)], [{ name: 'Made-up Sunflower Bakery' }, { name: 'Cafe Made-up Sunflower' }]), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed.map((d) => d.name).sort()).toEqual(['Cafe Made-up Sunflower', 'Made-up Sunflower Bakery'])
  })

  // Washington, Dec 26: a caterer not on Maps was drafted with no address, and the list gives one.
  it('a place not on Maps is filed with the list’s own address and phone, only as its page writes them', async () => {
    const filed: DraftSubmission[] = []
    const page = { url: list.url, body: '<p>Made-up Caterers</p><p>12 Oak Rd</p><p>Phone: (215) 555-0100</p><p>Another Caterer</p>' }
    const rows = [{ name: 'Made-up Caterers', address: '12 Oak Rd', city: 'Made-up City', state: 'PA', phone: '(215) 555-0100' }, { name: 'Another Caterer', address: '99 Invented Ave', phone: '(215) 555-0199' }]
    const site = async (name: string) => ({ url: `https://${name.split(' ')[0].toLowerCase()}.example/`, body: `<title>${name}</title>` })
    await draftList({ ...list, page }, base, reach([], rows, { findSite: vi.fn(async (name: string) => (await site(name)).url), open: vi.fn(async (u: string) => ({ url: u, body: `<title>${u.includes('made-up') ? 'Made-up Caterers' : 'Another Caterer'}</title>`, type: 'html' })) } as never), { ...forever, file: async (d) => void filed.push(d) })
    const of = (name: string) => filed.find((d) => d.name === name)!
    expect(of('Made-up Caterers')).toMatchObject({ address: '12 Oak Rd, Made-up City, PA', phone: '(215) 555-0100' })
    expect(of('Made-up Caterers').draft.sources.address).toEqual({ from: 'list', url: list.url })
    expect(of('Another Caterer')).toMatchObject({ address: '', phone: '' })
  })

  // Pittsburgh, Dec 31: a brewery whose list certifies only its own beer was drafted as certified, and nothing more.
  it('what the list says isn’t certified goes in the page’s box in the list’s own words; words not on its page are dropped', async () => {
    const filed: DraftSubmission[] = []
    const partly = { ...food, detailFields: [...food.detailFields.map((f) => (f.key === 'kosherCert' ? { ...f, caveat: { flagField: 'kosherPartial', noteField: 'kosherNote' } } : f)), { key: 'kosherPartial', type: 'boolean', label: 'Everything here is kosher' }, { key: 'kosherNote', type: 'textarea', label: 'What isn’t kosher?' }] } as unknown as CategoryConfig
    const page = { url: list.url, body: '<p>Made-up Brewery</p><p>Only beer of the Made-up brand is certified.</p><p>Made-up Grill</p><p>Glatt</p><p>Made-up Deli</p>' }
    const rows = [
      { name: 'Made-up Brewery', all_kosher: false, not_kosher_quote: 'Only beer of the Made-up brand is certified.' },
      // The reader's own words, which its page doesn't have.
      { name: 'Made-up Grill', all_kosher: false, not_kosher_quote: 'The bar is not supervised' },
      { name: 'Made-up Deli' },
    ]
    const r = reach([g('1', 'Made-up Brewery'), g('2', 'Made-up Grill'), g('3', 'Made-up Deli')], rows)
    await draftList({ ...list, page }, { ...base, categories: [shuls, partly] }, r, { ...forever, file: async (d) => void filed.push(d) })
    const of = (name: string) => filed.find((d) => d.name === name)!
    expect(of('Made-up Brewery').details).toMatchObject({ kosherCert: 'Made-up Vaad', kosherPartial: true, kosherNote: 'Only beer of the Made-up brand is certified.' })
    expect(of('Made-up Brewery').draft.sources.kosherNote).toEqual({ from: 'list', quote: 'Only beer of the Made-up brand is certified.', url: list.url })
    for (const name of ['Made-up Grill', 'Made-up Deli']) {
      expect(of(name).details.kosherPartial).toBeUndefined()
      expect(of(name).details.kosherNote).toBeUndefined()
    }
    // A page with no such box: the words go to the admin, never dropped.
    const plain: DraftSubmission[] = []
    await draftList({ ...list, page }, base, reach([g('1', 'Made-up Brewery')], rows.slice(0, 1)), { ...forever, file: async (d) => void plain.push(d) })
    expect(plain[0].draft.look).toContainEqual({ key: 'kosherCert', label: 'Kosher Certification', why: 'Its list says: “Only beer of the Made-up brand is certified.”', kind: 'doubt' })
  })

  // Columbus, Dec 31: a kosher food truck was drafted as the restaurant it belongs to, which isn't kosher, on three words of its name.
  it('Google’s place is taken for a row only when it is that place; one matched on its name alone is asked about', async () => {
    const filed: DraftSubmission[] = []
    const google = [g('1', 'Smoked On Elm BBQ'), g('2', 'Made-up Grill', { phone: '(215) 555-0102' }), g('3', 'Made-up Deli', { phone: '(215) 555-0103' }), g('4', 'Made-up Cafe', { phone: '(215) 555-0104' }), g('5', 'Made-up Pizza', { phone: '(215) 555-0105' })]
    const rows = [{ name: 'Smoked on Oak BBQ' }, { name: 'Made-up Grill' }, { name: 'Made-up Deli', phone: '215-555-0103' }, { name: 'Made-up Cafe', phone: '215-555-0199' }, { name: 'Made-up Pizza', address: '5 Elm St' }]
    const near: Record<string, string> = { Smoked: '1', Grill: '2', Deli: '3', Cafe: '4', Pizza: '5' }
    const search = vi.fn(async (q: string) => google.filter((x) => Object.entries(near).some(([w, id]) => q.includes(w) && x.placeId === id)).map((x) => ({ placeId: x.placeId, name: x.name ?? '', address: x.address ?? '' })))
    const count = await draftList(list, base, reach(google, rows, { search } as never), { ...forever, file: async (d) => void filed.push(d) })
    expect(count.notFoundNames).toEqual(['Smoked on Oak BBQ'])
    const asks = Object.fromEntries(filed.map((d) => [d.name, d.draft.look.filter((l) => l.key === 'place').map((l) => l.why)]))
    expect(asks).toEqual({
      'Made-up Grill': ['Its list gives only a name, “Made-up Grill”. Is this the place?'],
      'Made-up Deli': [],
      'Made-up Cafe': ['Its list gives another phone, 215-555-0199. Is this the place?'],
      'Made-up Pizza': [],
    })
  })

  // Louisville, Dec 31: a caterer under supervision only on request was drafted as certified, the words behind a row to open.
  it('what a list says of a place’s status is on the draft’s front; a place it says nothing of has no such line', async () => {
    const filed: DraftSubmission[] = []
    await draftList(list, base, reach([g('1', 'Made-up Caterers'), g('2', 'Made-up Grill')], [{ name: 'Made-up Caterers', address: '1 Elm St', notes: 'Must request supervision' }, { name: 'Made-up Grill', address: '2 Elm St', notes: '' }]), { ...forever, file: async (d) => void filed.push(d) })
    const cert = (name: string) => filed.find((d) => d.name === name)!.draft.look.filter((x) => x.key === 'kosherCert').map((x) => x.why)
    expect(cert('Made-up Caterers')).toEqual(['Its list adds: Must request supervision'])
    expect(cert('Made-up Grill')).toEqual([])
  })

  // Minneapolis, Dec 31: the web search for a mall's second counter found the first one's page.
  it('a row whose site turns out to be another branch’s is not found, by name, and never quietly the other branch', async () => {
    const filed: DraftSubmission[] = []
    const rows = [{ name: 'Made-up Buns', address: '180 Elm St' }, { name: 'Made-up Buns Upstairs', address: '392 Oak St' }]
    const first = g('1', 'Made-up Buns', { address: '180 Elm St, Made-up City, PA 19000, USA', website: 'https://buns.example/180' })
    const page = { url: 'https://buns.example/180', body: '<title>Made-up Buns Upstairs</title><p>Made-up Buns, 180 Elm St, Made-up City, PA 19000</p>' }
    const count = await draftList(list, base, reach([first], rows, { search: vi.fn(async (q: string) => (q.includes('392') ? [] : [{ placeId: '1', name: 'Made-up Buns', address: first.address! }])), findSite: vi.fn(async () => page.url), open: vi.fn(async () => page) } as never), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed.map((d) => d.name)).toEqual(['Made-up Buns'])
    expect(count.notFoundNames).toEqual(['Made-up Buns Upstairs'])
  })

  // Phoenix, Dec 31: the web search for a butcher found the certifier's list, which names it and gives its address.
  it('the list a place is on is never taken for its own website', async () => {
    const filed: DraftSubmission[] = []
    const shop = g('1', 'Made-up Butcher', { address: '8 Elm St, Made-up City, PA 19000, USA' })
    const body = '<title>Made-up Butcher</title><p>Made-up Butcher, 8 Elm St, Made-up City, PA 19000</p>'
    await draftList({ ...list, page: { url: list.url, body } }, base, reach([shop], [{ name: 'Made-up Butcher', address: '8 Elm St' }], { findSite: vi.fn(async () => 'https://www.vaad.example/list'), open: vi.fn(async (url: string) => ({ url, body })) } as never), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed.map((d) => [d.name, d.details.website])).toEqual([['Made-up Butcher', undefined]])
  })

  // Queens, Dec 31: a restaurant's Roslyn branch, not on Maps under its name, was taken for its Great Neck one and lost.
  it('a branch found only by its site isn’t quietly another branch’s draft', async () => {
    const neck = g('1', 'Colby Restaurant', { address: '75 Elm Plaza, Made-up City, PA 19000, USA' })
    const rows = [{ name: 'Colby Restaurant- Elmtown', address: '75 Elm Plaza' }, { name: 'Colby Restaurant- Oakville', address: 'The Intervale' }]
    const search = vi.fn(async (q: string) => (q.includes('Elm Plaza') ? [{ placeId: '1', name: 'Colby Restaurant', address: neck.address! }] : []))
    const site = { url: 'https://colby.example/', body: '<title>Colby Restaurant</title><p>Colby Restaurant- Oakville, Intervale</p>' }
    const count = await draftList(list, base, reach([neck], rows, { search, findSite: vi.fn(async () => site.url), open: vi.fn(async () => site) } as never), { ...forever, file: async () => {} })
    // Whichever is found first is drafted; the other is said by name.
    expect([count.drafted, count.notFoundNames.length]).toEqual([1, 1])
  })

  // Detroit, Dec 31: a list that writes its own symbol on most rows; Columbus: another body's on one.
  it('the one body a list names on most rows is its own; one on a single row is asked about', async () => {
    const run = async (rows: ListRead['places']) => {
      const filed: DraftSubmission[] = []
      await draftList(list, base, reach([g('1', 'Made-up Bakery'), g('2', 'Made-up Grill'), g('3', 'Made-up Deli')], rows), { ...forever, file: async (x) => void filed.push(x) })
      return Object.fromEntries(filed.map((x) => [x.name, x.details.kosherCert]))
    }
    const at = [{ name: 'Made-up Bakery', address: '1 Elm St' }, { name: 'Made-up Grill', address: '2 Elm St' }, { name: 'Made-up Deli', address: '3 Elm St' }]
    expect(await run([{ ...at[0], agency: 'M-UV' }, { ...at[1], agency: 'M-UV' }, at[2]])).toEqual({ 'Made-up Bakery': 'Made-up Vaad', 'Made-up Grill': 'Made-up Vaad', 'Made-up Deli': 'Made-up Vaad' })
    expect(await run([{ ...at[0], agency: 'KXX' }, at[1], at[2]])).toEqual({ 'Made-up Bakery': undefined, 'Made-up Grill': 'Made-up Vaad', 'Made-up Deli': 'Made-up Vaad' })
  })

  // South Florida, Dec 31: a restaurant taken for the pizza shop of the same owner, four doors down, and lost.
  it('a neighbour whose name begins alike is a place of its own: drafted, or not found by name', async () => {
    const rows = [{ name: 'Ari’s Delicious Pizza', address: '3330 Elm Rd' }, { name: 'Ari’s Bamboo Kitchen', address: '3322 Elm Rd' }]
    const google = [g('1', 'Ari’s Delicious Pizza', { address: '3330 Elm Rd, Made-up City, PA 19000, USA' }), g('2', 'Bamboo Kitchen', { address: '3322 Elm Rd, Made-up City, PA 19000, USA' })]
    const search = vi.fn(async (q: string) => google.filter((x) => q.includes(x.address!.slice(0, 4))).map((x) => ({ placeId: x.placeId, name: x.name ?? '', address: x.address ?? '' })))
    const site = { url: 'https://order.example/', body: '<title>Ari’s Bamboo Kitchen</title><p>Ari’s Bamboo Kitchen, 3322 Elm Rd, Made-up City, PA 19000</p>' }
    const count = await draftList(list, base, reach(google, rows, { search, findSite: vi.fn(async () => site.url), open: vi.fn(async () => site) } as never), { ...forever, file: async () => {} })
    expect(count.drafted + count.notFoundNames.length).toBe(2)
  })

  // The Bay Area and Detroit, Dec 31: a market folded into the deli inside it, and a store into its pizza counter, with nothing said.
  it('two rows that become one draft are said, unless they are one row written twice', async () => {
    const store = g('1', 'Grove One Stop', { address: '5 Elm St, Made-up City, PA 19000, USA', phone: '(215) 555-0100' })
    const search = vi.fn(async () => [{ placeId: '1', name: 'Grove One Stop', address: store.address! }])
    const run = (rows: ListRead['places']) => draftList(list, base, reach([store], rows, { search } as never), { ...forever, file: async () => {} })
    const phone = '215-555-0100'
    expect((await run([{ name: 'Grove One Stop', phone }, { name: 'Grove Superior One', phone }])).together).toEqual(['Grove Superior One (with Grove One Stop)'])
    expect((await run([{ name: 'Grove One Stop', address: '5 Elm St' }, { name: 'Grove One Stop', address: '5 Elm Street' }])).together).toBeUndefined()
  })

  // Cincinnati, Dec 31: a bistro's two kitchens are two rows, and the draft said Meat; a place whose renewal is on hold said nothing of it.
  it('a place under two rows is what both say, and its certifier comes with the list’s own entry', async () => {
    const filed: DraftSubmission[] = []
    const page = { url: list.url, body: '<p>Made-up Bistro · Meat Kitchen</p><p>1 Elm St</p><p>Glatt.</p><p>Made-up Bistro · Dairy Kitchen</p><p>1 Elm St</p><p>Made-up Coffee</p><p>Renewal on hold.</p>' }
    const multi = { ...food, detailFields: food.detailFields.map((f) => (f.key === 't' ? { ...f, multiSelect: true } : f)) } as unknown as CategoryConfig
    const rows = [{ name: 'Made-up Bistro · Meat Kitchen', address: '1 Elm St', food_types: ['Meat'] }, { name: 'Made-up Bistro · Dairy Kitchen', address: '1 Elm St', food_types: ['Dairy'] }, { name: 'Made-up Coffee' }]
    const google = [g('1', 'Made-up Bistro'), g('2', 'Made-up Coffee')]
    const search = vi.fn(async (q: string) => google.filter((x) => q.includes((x.name ?? '').split(' ')[1])).map((x) => ({ placeId: x.placeId, name: x.name ?? '', address: x.address ?? '' })))
    await draftList({ ...list, page }, { ...base, categories: [shuls, multi] }, reach(google, rows, { search } as never), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed.map((d) => d.name).sort()).toEqual(['Made-up Bistro', 'Made-up Coffee'])
    expect(filed.find((d) => d.name === 'Made-up Bistro')!.details.t).toEqual(['Meat', 'Dairy'])
    expect(filed.find((d) => d.name === 'Made-up Coffee')!.draft.sources.kosherCert).toEqual({ from: 'list', quote: 'Renewal on hold.', url: list.url })
  })

  // Columbus, Dec 31: caterers certified only on request, by a heading over all of them.
  it('what a list says over several places isn’t dropped: the admin is told, in the list’s words', async () => {
    const filed: DraftSubmission[] = []
    const page = { url: list.url, body: '<p>Made-up Grill</p><p>Certified only when there is a table card.</p><p>Made-up Deli</p><p>Made-up Cafe</p>' }
    const quote = 'Certified only when there is a table card.'
    await draftList({ ...list, page }, base, reach([g('1', 'Made-up Cafe')], [{ name: 'Made-up Grill' }, { name: 'Made-up Deli' }, { name: 'Made-up Cafe', all_kosher: false, not_kosher_quote: quote }]), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed.find((d) => d.name === 'Made-up Cafe')!.draft.look).toContainEqual({ key: 'kosherCert', label: 'Kosher Certification', why: `Its list says: “${quote}”`, kind: 'doubt' })
  })

  // Washington, Dec 26: a summer camp both readings kept, drafted as any restaurant.
  it('a place on Maps that Google calls neither a food place nor a shop is drafted with that question; a caterer isn’t', async () => {
    const filed: DraftSubmission[] = []
    await draftList(list, base, reach([g('1', 'Made-up Camp', { types: ['establishment', 'point_of_interest'] }), g('2', 'Made-up Caterers', { types: ['establishment', 'food'] })], [{ name: 'Made-up Camp', address: '1 Elm St' }, { name: 'Made-up Caterers', address: '2 Elm St' }]), { ...forever, file: async (d) => void filed.push(d) })
    const of = (name: string) => filed.find((d) => d.name === name)!.draft.look
    expect(of('Made-up Camp')[0]).toEqual({ key: 'kind', label: 'A place to go?', why: 'Google Maps doesn’t call it a place that sells food, or a shop', kind: 'doubt' })
    expect(of('Made-up Caterers').some((l) => l.key === 'kind')).toBe(false)
  })

  it('a row two readings disagreed about is drafted with that question first', async () => {
    const filed: DraftSubmission[] = []
    await draftList(list, base, reach([g('1', 'Made-up Camp')], [{ name: 'Made-up Camp', toGoUnsure: true }]), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed[0].draft.look[0]).toEqual({ key: 'kind', label: 'A place to go?', why: 'One reading of the list took it for a maker, a supplier or an institution’s own kitchen', kind: 'doubt' })
  })

  // The owner, Dec 26: a campus dining hall belongs if it's public, and it's hard to know.
  it('an institution’s own dining hall is drafted with the question for the admin, first; another place has none', async () => {
    const drafts: DraftSubmission[] = []
    await draftList(list, base, reach([g('p1', 'Made-up Dining Commons'), g('p2', 'Elm Street Bagels')], [{ name: 'Made-up Dining Commons', host: 'Made-up University' }, { name: 'Elm Street Bagels' }]), { file: async (d) => void drafts.push(d), ...forever })
    const of = (name: string) => drafts.find((d) => d.name === name)!.draft.look
    expect(of('Made-up Dining Commons')[0]).toEqual({ key: 'kind', label: 'Open to the public?', why: 'Part of Made-up University: it may serve only its own people', kind: 'doubt' })
    expect(of('Elm Street Bagels').some((l) => l.key === 'kind')).toBe(false)
  })

  it('past the quick mark a place is filed with its site unread, said as that', async () => {
    const filed: DraftSubmission[] = []
    const r = reach([g('1', 'Made-up Bakery', { website: 'https://bakery.example/' })], [{ name: 'Made-up Bakery' }])
    const count = await draftList(list, base, r, { quickAfter: 0, stopAfter: Infinity, now: () => 1, file: async (d) => void filed.push(d) })
    expect(count.drafted).toBe(1)
    expect(filed[0].draft.look.map((l) => l.why)).toEqual(expect.arrayContaining(['Not read yet', 'Its website isn’t read yet']))
    expect(filed[0].details.kosherCert).toBe('Made-up Vaad')
    expect(r.open).not.toHaveBeenCalled()
  })

  it('past the stop a place isn’t reached, and that is counted', async () => {
    const filed: DraftSubmission[] = []
    const count = await draftList(list, base, reach([g('1', 'Made-up Bakery')], [{ name: 'Made-up Bakery' }, { name: 'Made-up Grill' }]), { quickAfter: 0, stopAfter: 0, now: () => 1, file: async (d) => void filed.push(d) })
    expect(filed).toEqual([])
    expect(count).toMatchObject({ read: 2, drafted: 0, notReached: 2 })
  })

  it('a guide with no page for a certifier’s places drafts none', async () => {
    const filed: DraftSubmission[] = []
    const count = await draftList(list, { ...base, categories: [shuls] }, reach([g('1', 'Made-up Bakery')], [{ name: 'Made-up Bakery' }]), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed).toEqual([])
    expect(count.notFound).toBe(1)
  })
})

describe('a given list’s certifier, as one of the page’s choices', () => {
  const options = (c: CategoryConfig | undefined) => c?.detailFields.find((f) => f.key === 'kosherCert')?.options?.map((o) => o.value)

  it('is added when it isn’t one, and its places can then say it', async () => {
    const [got] = withCertifier([shuls, food], 'Another Vaad')
    expect(got.added).toBe('Another Vaad')
    expect(options(got.category)).toEqual(['Made-up Vaad', 'Another Vaad'])
    // The page it was given isn't changed.
    expect(options(food)).toEqual(['Made-up Vaad'])
    const filed: DraftSubmission[] = []
    await draftList({ ...list, who: 'Another Vaad' }, { ...base, categories: [shuls, got.category] }, reach([g('1', 'Made-up Bakery')], [{ name: 'Made-up Bakery' }]), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed[0].details.kosherCert).toBe('Another Vaad')
    expect(filed[0].draft.look.filter((l) => l.key === 'kosherCert')).toEqual([])
  })

  it('one that is a choice already, however it’s written, adds nothing', () => {
    expect(withCertifier([food], 'Made-up Vaad')).toEqual([])
    expect(withCertifier([food], 'Made-up Vaad of Greater Made-up City')).toEqual([])
  })

  it('a name that isn’t plainly a certifier’s adds nothing: a page titled Home is no certifier', () => {
    expect(withCertifier([food], 'Home')).toEqual([])
    // One word that only says what such a body does is nobody's name.
    expect(withCertifier([food], 'Kashrus')).toEqual([])
    expect(withCertifier([food], 'Kosher')).toEqual([])
    expect(withCertifier([food], 'Elmtown Kashrus')[0]?.added).toBe('Elmtown Kashrus')
    // Detroit's (Dec 31), whose 26 places were drafted with no certifier.
    expect(withCertifier([food], 'Council of Orthodox Rabbis of Greater Elmtown')[0]?.added).toBe('Council of Orthodox Rabbis of Greater Elmtown')
    expect(withCertifier([food], "Elmtown Va'ad")[0]?.added).toBe("Elmtown Va'ad")
    expect(withCertifier([food], 'Jewish Federation of Greater Elmtown')).toEqual([])
    expect(withCertifier([food], 'GoDaddy')).toEqual([])
    expect(withCertifier([food], '')).toEqual([])
    // An agency known here is added by its name.
    expect(withCertifier([food], 'Star-K')[0]?.added).toBe('Star-K')
  })

  it('a guide with no page that has a hechsher adds nothing', () => {
    expect(withCertifier([shuls], 'Another Vaad')).toEqual([])
  })
})

// The rehearsal, Dec 24: a certifier's supermarkets were filed under Food.
// With a certification field on the page of shops, shown only for a
// Kosher Store, they go there as Kosher Stores with their certifier.
describe('a list’s shops, on the page of shops', () => {
  const cert = (options: string[]) => ({ key: 'kosherCert', type: 'select', label: 'Kosher Certification', holds: 'hechsher', options: options.map((v) => ({ value: v, label: v })), showIf: { field: 'isKosher', equals: 'Kosher Store' } })
  const shops = {
    id: 'shops', label: 'Shop', pluralLabel: 'Shops', active: true,
    detailFields: [{ key: 'isKosher', type: 'select', label: 'Kosher Store', options: [{ value: 'Kosher Store', label: 'Kosher Store' }, { value: 'Kosher Items', label: 'Kosher Items' }] }, cert(['Made-up Vaad']), { key: 'm', type: 'tags', label: 'Kosher items available', countLabel: 'kosher item', showCountInHeader: true }],
  } as unknown as CategoryConfig
  const eats = { ...food, detailFields: [...food.detailFields, { key: 'dishes', type: 'tags', label: 'Main dishes', countLabel: 'dish', showCountInHeader: true }] } as unknown as CategoryConfig
  const rows = [{ name: 'Made-up Market', kind: 'Supermarket' }, { name: 'Made-up Grill', kind: 'Restaurant', food_types: ['Meat'] }, { name: 'Made-up Butcher', kind: 'Butcher' }, { name: 'Made-up Bagels', kind: 'Restaurant, Grocery' }]
  const places = [g('1', 'Made-up Market', { types: ['supermarket'] }), g('2', 'Made-up Grill', { types: ['restaurant'] }), g('3', 'Made-up Butcher'), g('4', 'Made-up Bagels', { types: ['restaurant'] })]
  const drafted = async (categories: CategoryConfig[]) => {
    const filed: DraftSubmission[] = []
    await draftList(list, { ...base, categories }, reach(places, rows), { ...forever, file: async (d) => void filed.push(d) })
    return Object.fromEntries(filed.map((d) => [d.name, d]))
  }

  it('what the list calls a shop is one; a shop that is also somewhere to eat isn’t', () => {
    expect(['Supermarket', 'Butcher', 'Grocery', 'Fish Store', 'Mini Market'].map((kind) => listedShop({ kind }))).toEqual([true, true, true, true, true])
    expect(['Restaurant', 'Restaurant, Grocery', 'Bakery', 'Cafe, Bagels', 'Caterer', ''].map((kind) => listedShop({ kind }))).toEqual([false, false, false, false, false, false])
  })

  // Kansas City, Dec 31: a supermarket chain's branch, on a certifier's list for its deli and bakery, was drafted as a Kosher Store.
  it('a shop on a list isn’t called a kosher store by the draft: its certifier is kept and the admin is asked', async () => {
    const d = await drafted([shuls, shops, eats])
    expect(d['Made-up Market']).toMatchObject({ category: 'shops', details: { kosherCert: 'Made-up Vaad' } })
    expect(d['Made-up Market'].details.isKosher).toBeUndefined()
    expect(d['Made-up Market'].draft.look).toContainEqual({ key: 'isKosher', label: 'Kosher Store', why: 'Made-up Vaad certifies it; all of the store, or a part of it?', kind: 'doubt' })
    // A place to eat has no such question.
    expect(d['Made-up Grill'].draft.look.some((l) => l.key === 'isKosher')).toBe(false)
  })

  // Shops stands before Eats, as Grocery stands before Food in a guide.
  it('shops go to the page of shops, with the certifier; everything else to the page of dishes', async () => {
    const got = await drafted([shops, shuls, eats])
    expect(Object.fromEntries(Object.entries(got).map(([name, d]) => [name, d.category]))).toEqual({ 'Made-up Market': 'shops', 'Made-up Butcher': 'shops', 'Made-up Grill': 'restaurant', 'Made-up Bagels': 'restaurant' })
    // Whether the whole shop is kosher is the admin's to say (the test above).
    expect(got['Made-up Market'].details).toMatchObject({ kosherCert: 'Made-up Vaad' })
    expect(got['Made-up Market'].draft.sources.kosherCert).toEqual({ from: 'list', url: 'https://vaad.example/list' })
    // A restaurant's page has no such gate, and gets no such question.
    expect(got['Made-up Grill'].details).toMatchObject({ kosherCert: 'Made-up Vaad', t: 'Meat' })
    expect(got['Made-up Grill'].details.isKosher).toBeUndefined()
  })

  // Washington's directory, Dec 26: its kinds are tabs, not words on a
  // row, and two supermarkets were filed under Food.
  it('a row whose kind the list doesn’t say is a shop when Google says it is one; and one not on Maps keeps the list’s name', async () => {
    const filed: DraftSubmission[] = []
    const unsaid = [{ name: 'Made-up Market', address: '1 Elm St' }, { name: 'Made-up Grill', address: '2 Elm St' }, { name: 'Elm Caterers', address: '9 Far Rd' }]
    const r = reach([g('1', 'Made-up Market', { types: ['supermarket', 'grocery_or_supermarket'] }), g('2', 'Made-up Grill', { types: ['restaurant'] })], unsaid, { findSite: vi.fn(async () => null) })
    await draftList(list, { ...base, categories: [shops, shuls, eats] }, r, { ...forever, file: async (d) => void filed.push(d) })
    const by = Object.fromEntries(filed.map((d) => [d.name, d]))
    expect(by['Made-up Market'].category).toBe('shops')
    expect(by['Made-up Market'].details).toMatchObject({ kosherCert: 'Made-up Vaad' })
    expect(by['Made-up Grill'].category).toBe('restaurant')
    // Never "Elm Caterers, 9 Far Rd" for a name.
    expect(Object.keys(by).some((n) => n.includes(','))).toBe(false)
  })

  // Washington's directory, Dec 26: one business listed by its counters.
  it('a business the list names as a bakery and as a supermarket is one draft, on the page of shops', async () => {
    const filed: DraftSubmission[] = []
    const counters = [{ name: 'Made-up Market Bakery', kind: 'Bakery', address: '1 Elm St' }, { name: 'Made-up Market', kind: 'Supermarket', address: '1 Elm St' }]
    await draftList(list, { ...base, categories: [shops, shuls, eats] }, reach([g('1', 'Made-up Market', { types: ['supermarket'] })], counters), { ...forever, file: async (d) => void filed.push(d) })
    expect(filed.map((d) => [d.name, d.category])).toEqual([['Made-up Market', 'shops']])
  })

  it('a row that names only a supermarket’s bakery is still filed as the supermarket Google says it is', async () => {
    const filed: DraftSubmission[] = []
    await draftList(list, { ...base, categories: [shops, shuls, eats] }, reach([g('1', 'Made-up Market', { types: ['bakery', 'supermarket', 'grocery_or_supermarket'] }), g('2', 'Made-up Bakery', { types: ['bakery'] })], [{ name: 'Made-up Market Bakery', kind: 'Bakery', address: '1 Elm St' }, { name: 'Made-up Bakery', kind: 'Bakery', address: '2 Elm St' }]), { ...forever, file: async (d) => void filed.push(d) })
    expect(Object.fromEntries(filed.map((d) => [d.name, d.category]))).toEqual({ 'Made-up Market': 'shops', 'Made-up Bakery': 'restaurant' })
  })

  it('where the page of shops has no certification field, they stay on the one page that has, as before', async () => {
    const plain = { ...shops, detailFields: shops.detailFields.filter((f) => f.key !== 'kosherCert') } as unknown as CategoryConfig
    const got = await drafted([plain, shuls, eats])
    expect(Object.values(got).map((d) => d.category)).toEqual(['restaurant', 'restaurant', 'restaurant', 'restaurant'])
  })

  it('a new certifier becomes a choice on every page that has the field', () => {
    const added = withCertifier([shops, shuls, eats], 'Another Vaad')
    expect(added.map((a) => [a.category.id, a.category.detailFields.find((f) => f.key === 'kosherCert')?.options?.map((o) => o.value)])).toEqual([['shops', ['Made-up Vaad', 'Another Vaad']], ['restaurant', ['Made-up Vaad', 'Another Vaad']]])
  })
})
