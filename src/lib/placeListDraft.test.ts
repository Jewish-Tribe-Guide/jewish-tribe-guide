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
    const r = reach([g('1', 'Made-up Bakery'), g('2', 'Made-up Grill', { types: ['restaurant'] })], [{ name: 'Made-up Bakery', address: '1 Elm St' }, { name: 'Made-up Grill', address: '2 Elm St', food_type: 'Meat' }])
    const count = await draftList(list, base, r, { ...forever, file: async (d) => void filed.push(d) })
    expect(count).toEqual({ read: 2, drafted: 2, listed: 0, waiting: 0, notFound: 0, notReached: 0, whole: true })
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
  const rows = [{ name: 'Made-up Market', kind: 'Supermarket' }, { name: 'Made-up Grill', kind: 'Restaurant', food_type: 'Meat' }, { name: 'Made-up Butcher', kind: 'Butcher' }, { name: 'Made-up Bagels', kind: 'Restaurant, Grocery' }]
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

  // Shops stands before Eats, as Grocery stands before Food in a guide.
  it('shops go to the page of shops as Kosher Stores, with the certifier; everything else to the page of dishes', async () => {
    const got = await drafted([shops, shuls, eats])
    expect(Object.fromEntries(Object.entries(got).map(([name, d]) => [name, d.category]))).toEqual({ 'Made-up Market': 'shops', 'Made-up Butcher': 'shops', 'Made-up Grill': 'restaurant', 'Made-up Bagels': 'restaurant' })
    expect(got['Made-up Market'].details).toMatchObject({ kosherCert: 'Made-up Vaad', isKosher: 'Kosher Store' })
    expect(got['Made-up Market'].draft.sources.isKosher).toEqual({ from: 'list', url: 'https://vaad.example/list' })
    // A restaurant's page has no such gate, and gets no such answer.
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
    expect(by['Made-up Market'].details).toMatchObject({ kosherCert: 'Made-up Vaad', isKosher: 'Kosher Store' })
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
