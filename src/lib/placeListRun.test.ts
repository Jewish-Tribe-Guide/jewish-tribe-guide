import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CategoryConfig } from './categories'
import { pageTextHash } from './eventsPageReader'
import { READER_VERSIONS, withReaderVersion } from './readerVersion'
import type { PlaceSync } from './googlePlaces'
import { htmlToText } from './menuReader'
import type { DraftReach, DraftSubmission } from './placeDraftRun'
import type { ListRead } from './placeListRead'
import { LIST_NEW_PER_NIGHT, partHash } from './placeListWatch'
import { runPlaceListWatch, type ListGuide, type ListRunReach } from './placeListRun'
import type { ResourceRow } from '@/types'

// Made-up places and a made-up certifier throughout; the page and its
// hechsher field are named as no real one is.
const eats = { id: 'eats', label: 'Eats', pluralLabel: 'Eats', active: true, detailFields: [{ key: 'site', type: 'url', label: 'Website' }, { key: 'supervision', type: 'select', label: 'Supervision', holds: 'hechsher', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }, { value: 'Other Vaad', label: 'Other Vaad' }] }] } as unknown as CategoryConfig
const community = { region: 'Made-up City, PA', mapCenterLabel: null, name: 'Made-up City', timezone: 'America/New_York', mapCenter: { lat: 40, lng: -75 } } as unknown as ListGuide['community']
const URL_ = 'https://vaad.example/list'
const BODY = '<p>Made-up Grill, 1 Elm St. Made-up Bakery, 2 Elm St.</p>'
/** The page's words alone, and as today's list reader keeps them. */
const WORDS = pageTextHash(htmlToText(BODY))
const HASH = withReaderVersion(WORDS, 'list')
const watch = { communityId: 'made-up', url: URL_, label: 'Made-up Vaad', pageHash: 'older words' }

const row = (id: string, name: string, supervision: string[], over: Partial<ResourceRow> = {}) => ({ id, name, category: 'eats', status: 'approved', address: `${id} Elm St`, phone: null, anchor_id: 'community', distance: null, details: { supervision }, ...over }) as unknown as ResourceRow
const g = (placeId: string, name: string): PlaceSync & { placeId: string } => ({ placeId, name, hours: null, phone: null, address: `${placeId} Oak Ave, Made-up City, PA`, website: null, businessStatus: 'OPERATIONAL', description: null, types: ['restaurant'] })

let search: ReturnType<typeof vi.fn>
let filedNew: DraftSubmission[]
let filedGone: { id: string; payload: Record<string, unknown>; note: string; by: { name: string } }[]
let confirmed: string[]
let readList: ReturnType<typeof vi.fn>

function reach(read: Partial<ListRead> & { places: ListRead['places'] }, guide: Partial<ListGuide> = {}, google: (PlaceSync & { placeId: string })[] = []): Partial<ListRunReach> {
  search = vi.fn(async (q: string) => google.filter((p) => q.toLowerCase().includes((p.name ?? '').toLowerCase())).map((p) => ({ placeId: p.placeId, name: p.name ?? '', address: p.address ?? '' })))
  // Each made-up place has a town, as a list that can add places gives one: a
  // list of bare names only confirms (below).
  readList = vi.fn(async () => ({ whole: true, leftOut: 0, notOnPage: 0, ...read, places: read.places.map((p) => ({ city: 'Elmtown', ...p })) }))
  return {
    open: async () => ({ url: URL_, body: BODY }),
    readList: readList as never,
    guide: async () => ({ community, categories: [eats], rows: [], pending: [], earlier: [], ...guide }),
    drafting: () =>
      ({
        search,
        place: async (id: string) => google.find((p) => p.placeId === id) ?? null,
        open: async () => null,
        follow: async (u: string) => u,
        readPages: async () => ({ state: 'none' as const }),
        movement: vi.fn(),
        short: vi.fn(),
      }) as unknown as DraftReach,
    fileNew: async (_c, d) => void filedNew.push(d),
    fileGone: async (_c, gone, payload, note, by) => void filedGone.push({ id: gone.listing.id, payload: payload as unknown as Record<string, unknown>, note, by }),
    confirm: async (_c, ids) => (confirmed.push(...ids), ids.length),
    amend: async () => true,
  }
}

beforeEach(() => {
  filedNew = []
  filedGone = []
  confirmed = []
})

describe('a list given in Add’s box, read again at night', () => {
  // Keystone-K's list, Dec 27–28: read wrong, the reader fixed that day,
  // the page the same, and the next night's run didn't read it. With the
  // list reader's version raised (readerVersion.ts), an unchanged list is
  // read once more and then left alone again. A made-up list here.
  it('after a fix to the list reader: an unchanged list is read once more, then left alone', async () => {
    const real = await vi.importActual<typeof import('./readerVersion')>('./readerVersion')
    const NEXT = READER_VERSIONS.list + 1
    vi.resetModules()
    vi.doMock('./readerVersion', () => ({ ...real, withReaderVersion: (f: string, r: import('./readerVersion').Reader) => real.withReaderVersion(f, r, NEXT) }))
    try {
      const fixed = (await import('./placeListRun')).runPlaceListWatch
      const listed = [{ name: 'Made-up Grill', address: '1 Elm St' }]
      const rows = [row('1', 'Made-up Grill', ['Made-up Vaad'])]
      // Kept by the reader as it was before the fix.
      const out = await fixed({ ...watch, pageHash: HASH }, undefined, { reach: reach({ places: listed }, { rows }) })
      expect(readList).toHaveBeenCalledTimes(1)
      const now = real.withReaderVersion(WORDS, 'list', NEXT)
      expect(now).not.toBe(HASH)
      expect(out).toMatchObject({ ok: true, pageHash: now })
      const again = await fixed({ ...watch, pageHash: now }, undefined, { reach: reach({ places: listed }, { rows }) })
      expect(again).toEqual({ ok: true, filed: 0, pageHash: now })
      expect(readList).not.toHaveBeenCalled()
    } finally {
      vi.doUnmock('./readerVersion')
      vi.resetModules()
    }
  })

  it('the same words as last night: the AI isn’t asked, and none of the night’s reads is spent', async () => {
    const budget = { aiReads: 5 }
    const out = await runPlaceListWatch({ ...watch, pageHash: HASH }, budget, { reach: reach({ places: [] }) })
    expect(out).toEqual({ ok: true, filed: 0, pageHash: HASH })
    expect(readList).not.toHaveBeenCalled()
    expect(budget.aiReads).toBe(5)
  })

  it('its words changed: read, one of the night’s reads spent, and the new fingerprint kept', async () => {
    const budget = { aiReads: 5 }
    const out = await runPlaceListWatch(watch, budget, { reach: reach({ places: [{ name: 'Made-up Grill' }] }, { rows: [row('1', 'Made-up Grill', ['Made-up Vaad'])] }) })
    expect(readList).toHaveBeenCalledWith('Made-up Vaad', URL_, htmlToText(BODY), 'kosher')
    expect(budget.aiReads).toBe(4)
    expect(out).toMatchObject({ ok: true, filed: 0, pageHash: HASH })
  })

  // Dec 30: a place's Kosher box and Add ask whether a place is on a list
  // between readings. Only the three readers written by hand kept what
  // they read; a list on this reader kept counts alone.
  it('keeps the places it read on its watch: what tells which place each is, and what the list says of it', async () => {
    const read = { places: [{ name: 'Made-up Grill', address: '4 Oak Ave', phone: '', link: 'https://vaad.example/list/grill', food_types: ['Meat'], notes: 'Glatt', kind: 'Restaurant', all_kosher: null }, { name: 'Elm Street Bagels' }] }
    const out = await runPlaceListWatch(watch, undefined, { reach: reach(read, { rows: [row('1', 'Made-up Grill', ['Made-up Vaad'])] }) })
    expect(out.ok && out.check?.listRead).toEqual({ updated: null, entries: [{ name: 'Made-up Grill', address: '4 Oak Ave', city: 'Elmtown', link: 'https://vaad.example/list/grill', food_types: ['Meat'] }, { name: 'Elm Street Bagels', city: 'Elmtown' }] })
  })

  // Dec 25: what Keystone-K's own reader called an update.
  it('a place the list names that doesn’t say its certifier gets one card to add it, and isn’t asked twice', async () => {
    const rows = [row('1', 'Made-up Grill', [])]
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Made-up Grill' }] }, { rows }) })
    expect(out).toMatchObject({ ok: true, filed: 1 })
    expect(filedGone.map((f) => [f.id, (f.payload.details as Record<string, unknown>).kosherCert ?? (f.payload.details as Record<string, unknown>).supervision, (f.payload.listGone as { key: string }).key])).toEqual([['1', ['Made-up Vaad'], 'add:1:Made-up Vaad']])
    expect(filedGone[0].note).toContain('the guide doesn’t say Made-up Vaad')
    // Turned down once: the card it filed is in what was filed before.
    filedGone = []
    const again = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Made-up Grill' }] }, { rows, earlier: [{ id: 's1', status: 'rejected', payload: { listGone: { list: URL_, key: 'add:1:Made-up Vaad' } } }] as never }) })
    expect(again).toMatchObject({ ok: true, filed: 0 })
    expect(filedGone).toEqual([])
  })

  it('what an admin turned down under another reader isn’t asked again: a new place, and a hechsher to take off', async () => {
    const rows = [row('2', 'Made-up Deli', ['Made-up Vaad'])]
    const refused = [{ operation: 'create', targetId: null, payload: { name: 'Made-up Grill' } }, { operation: 'delete', targetId: '2', payload: null }]
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Made-up Grill' }, { name: 'Elm Street Bagels' }, { name: 'Oak Cafe' }, { name: 'Ash Bakery' }] }, { rows, refused }) })
    expect(out).toMatchObject({ ok: true })
    expect(filedGone).toEqual([])
    expect(search.mock.calls.map((c) => String(c[0])).some((q) => q.includes('Made-up Grill'))).toBe(false)
  })

  // KCL's list (Dec 26): a file of names and nothing else, linked from its home page.
  describe('a list kept behind a link, of bare names', () => {
    const names = [{ name: 'Made-up Grill', city: '' }, { name: 'Elm Street Bagels', city: '' }, { name: 'Oak Cafe', city: '' }]
    const rows = [row('1', 'Made-up Grill', ['Made-up Vaad']), row('2', 'Made-up Deli', ['Made-up Vaad']), row('3', 'Elm Street Bagels', [])]

    it('is read from what the page links to, not from the page', async () => {
      const r = reach({ places: names }, { rows })
      const out = await runPlaceListWatch(watch, undefined, { reach: { ...r, listBehind: async () => ({ text: 'Made-up Grill\nElm Street Bagels\nOak Cafe', url: 'https://vaad.example/files/list-2027.pdf' }) } })
      expect(readList).toHaveBeenCalledWith('Made-up Vaad', URL_, 'Made-up Grill\nElm Street Bagels\nOak Cafe', 'kosher')
      expect(out).toMatchObject({ ok: true })
    })

    it('only confirms: no place is drafted from a name, none is given the certifier, and one that says it and isn’t there gets its card', async () => {
      const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: names }, { rows }) })
      expect(filedNew).toEqual([])
      expect(search).not.toHaveBeenCalled()
      expect(confirmed).toEqual(['1'])
      // The deli says the certifier and no name could be it; the bagel shop, on the list, isn't marked from a name alone.
      expect(filedGone.map((f) => [f.id, (f.payload.listGone as { key: string }).key.split(':')[0]])).toEqual([['2', 'gone']])
      expect(out).toMatchObject({ ok: true, filed: 1 })
    })

    // Nashville, Dec 31: fifteen places on a list of names, none drafted, and nobody told.
    it('given by an admin, its names are looked for in the community’s area, each asked about; the rest are said by name', async () => {
      const google = [g('p1', 'Oak Cafe'), g('p2', 'Ash Bakery'), g('p3', 'Elm Street Bagels'), { ...g('p4', 'Pine Corner'), types: ['finance', 'establishment'] }]
      const places = [...names, { name: 'Pine Corner', city: '' }, { name: 'Ash Bakery', city: '' }, { name: 'Nowhere Doughnuts', city: '' }]
      const r = reach({ places }, { rows }, google)
      const at: Record<string, { lat: number; lng: number }> = { 'Oak Cafe': { lat: community.mapCenter.lat + 0.1, lng: community.mapCenter.lng }, 'Ash Bakery': { lat: community.mapCenter.lat + 1, lng: community.mapCenter.lng } }
      const findSite = vi.fn(async () => 'https://doughnuts.example/')
      const drafting = r.drafting!
      const out = await runPlaceListWatch(watch, undefined, { full: true, reach: { ...r, drafting: (x) => ({ ...drafting(x), findSite, search: async (q: string) => google.filter((p) => q.includes(p.name!)).map((p) => ({ placeId: p.placeId, name: p.name!, address: p.address ?? '', at: at[p.name!] })) }) } })
      // The cafe is near; the bakery of that name is a state away; the bagel shop is in the guide already; Pine Corner is a bank.
      expect(filedNew.map((d) => d.name)).toEqual(['Oak Cafe'])
      expect(filedNew[0].draft.look).toContainEqual(expect.objectContaining({ key: 'place', why: 'Is this the right “Oak Cafe”?' }))
      expect(findSite).not.toHaveBeenCalledWith('Nowhere Doughnuts', expect.anything())
      expect((out as { check: { list: unknown } }).check.list).toMatchObject({ notFound: expect.arrayContaining(['Ash Bakery', 'Nowhere Doughnuts', 'Pine Corner']) })
    })

    it('a name two readings wrote two ways is one row: found is found, and one not found is said once', async () => {
      const places = [{ name: 'Oak Cafe', city: '' }, { name: 'Oak Cafe (Pine Ave only)', city: '' }, { name: 'Nowhere Doughnuts', city: '' }, { name: 'Nowhere Doughnuts (all products)', city: '' }]
      const r = reach({ places }, {}, [])
      const drafting = r.drafting!
      const out = await runPlaceListWatch(watch, undefined, { full: true, reach: { ...r, drafting: (x) => ({ ...drafting(x), search: async (q: string) => (q.startsWith('Oak Cafe ') && !q.includes('Pine') ? [{ placeId: 'p1', name: 'Oak Cafe', address: '1 Elm St' }] : []), place: async () => g('p1', 'Oak Cafe') }) } })
      expect(filedNew.map((d) => d.name)).toEqual(['Oak Cafe'])
      expect((out as { check: { list: unknown } }).check.list).toMatchObject({ notFound: ['Nowhere Doughnuts'] })
    })

    it('at night its names aren’t looked for, and the list says which they are; it isn’t read again for them', async () => {
      const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: names }, { rows }) })
      expect((out as { check: { list: unknown } }).check.list).toMatchObject({ notLooked: ['Oak Cafe'] })
      expect((out as { pageHash?: string }).pageHash).toBeTruthy()
    })

    it('a file that can’t be read is said, and nothing is filed', async () => {
      const r = reach({ places: names }, { rows })
      const out = await runPlaceListWatch(watch, undefined, { reach: { ...r, listBehind: async () => ({ error: 'The list’s file answered 404' }) } })
      expect(out).toEqual({ ok: false, error: 'The list’s file answered 404' })
      expect(readList).not.toHaveBeenCalled()
    })

    it('a new edition of the file is a change, though the page’s words are the same', async () => {
      const body = (file: string) => `<p>Made-up Vaad certifies places across Elmtown.</p><a href="/files/${file}">See Complete Listing</a>`
      const first = await runPlaceListWatch({ ...watch, pageHash: null }, undefined, { reach: { ...reach({ places: names }, { rows }), open: async () => ({ url: URL_, body: body('list-june.pdf') }) } })
      const june = (first as { pageHash?: string }).pageHash
      expect(june).toBeTruthy()
      const same = await runPlaceListWatch({ ...watch, pageHash: june }, undefined, { reach: { ...reach({ places: names }, { rows }), open: async () => ({ url: URL_, body: body('list-june.pdf') }) } })
      expect(same).toEqual({ ok: true, filed: 0, pageHash: june })
      expect(readList).not.toHaveBeenCalled()
      await runPlaceListWatch({ ...watch, pageHash: june }, undefined, { reach: { ...reach({ places: names }, { rows }), open: async () => ({ url: URL_, body: body('list-december.pdf') }) } })
      expect(readList).toHaveBeenCalled()
    })
  })

  // The list exam, Dec 26: one reading in two took a pretzel shop the guide has for a maker.
  it('a guide place the list still names, which the reading took for not a place to go, hasn’t left the list', async () => {
    const rows = [row('1', 'Made-up Pretzel Co', ['Made-up Vaad']), row('2', 'Made-up Deli', ['Made-up Vaad'])]
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Elm Street Bagels' }, { name: 'Oak Cafe' }, { name: 'Ash Bakery' }], namedNotToGo: ['Made-up Pretzel Co'] }, { rows }) })
    expect(out).toMatchObject({ ok: true })
    // Only the deli, which the list doesn't name at all, gets a card.
    expect(filedGone.map((f) => f.id)).toEqual(['2'])
    expect(confirmed).toContain('1')
  })

  // Rule 1 (docs/design.md, Dec 31), whichever step loses the row: here the joined reading has one branch of the two that were read.
  it('a row read and then lost is said by name, and told to the site owner', async () => {
    const reportLost = vi.fn()
    const rows = [{ name: 'Elm Street Bagels', address: '5 Elm Blvd' }, { name: 'Elm Street Bagels', address: '904 Oak St' }]
    const out = await runPlaceListWatch(watch, undefined, { full: true, reach: { ...reach({ places: [rows[0]], rows }, {}, [{ ...g('p1', 'Elm Street Bagels'), address: '5 Elm Blvd, Elmtown' }]), reportLost } })
    expect((out as { check: { list: unknown } }).check.list).toMatchObject({ lost: ['Elm Street Bagels, 904 Oak St'] })
    expect(reportLost).toHaveBeenCalledWith(watch.communityId, URL_, ['Elm Street Bagels, 904 Oak St'])
  })

  // Washington, Dec 26: 44 rows, 31 drafts, and nothing said which were missing.
  it('says by name which rows it made no draft for, and why', async () => {
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Elm Street Bagels' }, { name: 'Nowhere Doughnuts' }], namedNotToGo: ['Made-up Bottling Co', 'Elm Street Bagels'] }, {}, [g('p1', 'Elm Street Bagels')]) })
    // The bagel shop, which one reading of two kept, is drafted: not left out.
    expect((out as { check: { list: unknown } }).check.list).toMatchObject({ notFound: ['Nowhere Doughnuts'], notToGo: ['Made-up Bottling Co'] })
  })

  it('names a chain’s branch the reading left out, by its address, when another branch is kept', async () => {
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Total Mart', address: '700 Oak Ave' }], namedNotToGo: ['Total Mart'], notToGoRows: [{ name: 'Total Mart', address: '9 Elm St' }] }, {}, [g('p1', 'Total Mart')]) })
    expect((out as { check: { list: { notToGo?: string[] } } }).check.list.notToGo).toEqual(['Total Mart, 9 Elm St'])
  })

  it('with the night’s reads spent it waits, unread, for a night with room', async () => {
    const out = await runPlaceListWatch(watch, { aiReads: 0 }, { reach: reach({ places: [{ name: 'Made-up Grill' }] }) })
    expect(out).toEqual({ ok: true, filed: 0, skipped: true })
    expect(readList).not.toHaveBeenCalled()
  })

  it('a place that joined the list is drafted; one the guide has, one waiting and one turned down before are not, and Google isn’t asked about them', async () => {
    const places = [{ name: 'Made-up Grill', address: '1 Elm St' }, { name: 'Made-up Bakery' }, { name: 'Made-up Sushi' }, { name: 'Made-up Falafel', address: '7 Oak Ave' }]
    const guide = {
      rows: [row('1', 'Made-up Grill', ['Made-up Vaad'])],
      pending: [{ id: 's1', payload: { name: 'Made-up Bakery', category: 'eats', details: {} } }],
      earlier: [{ id: 's0', status: 'rejected', payload: { name: 'Made-up Sushi', category: 'eats', details: {}, draft: { given: URL_ } } }],
    }
    const out = await runPlaceListWatch(watch, { aiReads: 5 }, { reach: reach({ places }, guide, [g('7', 'Made-up Falafel'), g('8', 'Made-up Sushi'), g('9', 'Made-up Bakery')]) })
    expect(filedNew.map((d) => d.name)).toEqual(['Made-up Falafel'])
    // Its certifier from the list itself, on the page with a hechsher field.
    expect(filedNew[0]).toMatchObject({ category: 'eats', details: { supervision: 'Made-up Vaad' }, draft: { given: URL_ } })
    expect(search).toHaveBeenCalledTimes(1)
    expect(out).toMatchObject({ ok: true, filed: 1, pageHash: HASH })
    // The place the list agrees with has its hechsher dated.
    expect(confirmed).toEqual(['1'])
  })

  it('a place that says its certifier and is no longer on it gets one card, to take the certifier off or keep it', async () => {
    const rows = [row('1', 'Made-up Grill', ['Made-up Vaad']), row('2', 'Made-up Deli', ['Made-up Vaad', 'Other Vaad']), row('3', 'Made-up Wok', ['Other Vaad'])]
    const out = await runPlaceListWatch(watch, { aiReads: 5 }, { reach: reach({ places: [{ name: 'Made-up Grill' }] }, { rows }) })
    expect(filedGone).toHaveLength(1)
    const [card] = filedGone
    expect(card.id).toBe('2')
    // Nothing is changed on the listing: the card proposes it without the certifier.
    expect(card.payload).toMatchObject({ category: 'eats', name: 'Made-up Deli', details: { supervision: ['Other Vaad'] }, source: { readBy: 'ai', from: 'Made-up Vaad’s list', named: 'Made-up Vaad' } })
    expect(card.note).toContain('no longer has this place by this name')
    expect(card.by).toEqual({ name: 'Made-up Vaad list (automated)' })
    expect(out).toMatchObject({ ok: true, filed: 1, check: { result: 'differs', queue: 'filed', differences: ['Made-up Deli: Says Made-up Vaad, no longer on the list'] } })
  })

  it('a card filed before, whatever became of it, isn’t filed again', async () => {
    const rows = [row('1', 'Made-up Grill', ['Made-up Vaad']), row('2', 'Made-up Deli', ['Made-up Vaad'])]
    const first = reach({ places: [{ name: 'Made-up Grill' }] }, { rows })
    await runPlaceListWatch(watch, undefined, { reach: first })
    const earlier = [{ id: 's9', status: 'rejected', payload: filedGone[0].payload }]
    filedGone = []
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Made-up Grill' }] }, { rows, earlier }) })
    expect(filedGone).toEqual([])
    expect(out).toMatchObject({ ok: true, filed: 0, check: { queue: 'before', differences: ['Made-up Deli: Says Made-up Vaad, no longer on the list (filed before)'] } })
  })

  it('a reading that wasn’t whole never says a place left: the reader missing it is not the place leaving', async () => {
    const rows = [row('1', 'Made-up Grill', ['Made-up Vaad']), row('2', 'Made-up Deli', ['Made-up Vaad'])]
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Made-up Grill' }], whole: false }, { rows }) })
    expect(filedGone).toEqual([])
    expect(out).toMatchObject({ ok: true, filed: 0, check: { note: 'Not the whole list could be read, so no place is said to have left it.' } })
    // Read once more the next night, then left until its words change.
    expect(out).toMatchObject({ pageHash: partHash(HASH) })
    const again = await runPlaceListWatch({ ...watch, pageHash: partHash(HASH) }, undefined, { reach: reach({ places: [{ name: 'Made-up Grill' }], whole: false }, { rows }) })
    expect(readList).toHaveBeenCalled()
    expect(again).toMatchObject({ pageHash: HASH })
    expect(filedGone).toEqual([])
  })

  it('nor does one that gave a name the page’s own words don’t have', async () => {
    const rows = [row('1', 'Made-up Grill', ['Made-up Vaad']), row('2', 'Made-up Deli', ['Made-up Vaad'])]
    await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Made-up Grill' }], notOnPage: 1 }, { rows }) })
    expect(filedGone).toEqual([])
  })

  it('most of its places gone at once files nothing: the page changed', async () => {
    const rows = ['Grill', 'Deli', 'Wok', 'Sushi', 'Falafel'].map((n, i) => row(String(i + 1), `Made-up ${n}`, ['Made-up Vaad']))
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [{ name: 'Made-up Grill' }] }, { rows }) })
    expect(filedGone).toEqual([])
    expect(out).toMatchObject({ ok: true, filed: 0, check: { note: 'Most of its places looked gone at once, so the page may have changed: none is said to have left.' } })
  })

  it('a list read as no places at all is a page that changed, said so, with nothing filed', async () => {
    const out = await runPlaceListWatch(watch, undefined, { reach: reach({ places: [] }, { rows: [row('2', 'Made-up Deli', ['Made-up Vaad'])] }) })
    expect(out).toEqual({ ok: false, error: 'Read no places from this list; its page may have changed. Nothing filed.' })
    expect(filedGone).toEqual([])
  })

  it('more new places than one night drafts: the rest wait, and the list is read again the next night', async () => {
    const names = Array.from({ length: LIST_NEW_PER_NIGHT + 2 }, (_, i) => `Made-up Place ${String.fromCharCode(65 + i)}${String.fromCharCode(65 + i)}`)
    const out = await runPlaceListWatch(watch, { aiReads: 5 }, { reach: reach({ places: names.map((name) => ({ name })) }, {}, names.map((n, i) => g(String(100 + i), n))) })
    expect(filedNew).toHaveLength(LIST_NEW_PER_NIGHT)
    expect(out).toMatchObject({ ok: true, filed: LIST_NEW_PER_NIGHT, check: { note: '2 new places wait for the next reading.' } })
    expect(out).not.toHaveProperty('pageHash')
  })

  it('a list just given is read whether or not its words changed, all its places, outside the night’s reads', async () => {
    const names = Array.from({ length: LIST_NEW_PER_NIGHT + 2 }, (_, i) => `Made-up Place ${String.fromCharCode(65 + i)}${String.fromCharCode(65 + i)}`)
    const budget = { aiReads: 0 }
    const out = await runPlaceListWatch({ ...watch, pageHash: HASH }, budget, { full: true, reach: reach({ places: names.map((name) => ({ name })) }, {}, names.map((n, i) => g(String(100 + i), n))) })
    expect(filedNew).toHaveLength(names.length)
    expect(out).toMatchObject({ ok: true, pageHash: HASH })
  })

  // The rehearsal, Dec 24: a place given by name and still waiting is on
  // the list too, and the list's certifier goes on it.
  it('a place waiting in To do that the list names gets its certifier; not from a reading that wasn’t whole', async () => {
    const waiting = { id: 's1', note: null, payload: { category: 'eats', name: 'Made-up Grill', address: '', details: {}, draft: { given: 'Made-up Grill', sources: {}, look: [{ key: 'supervision', label: 'Supervision', why: 'Its site names no certifier', kind: 'blank' }] } } }
    const amend = vi.fn(async (..._args: unknown[]) => true)
    const out = await runPlaceListWatch(watch, undefined, { reach: { ...reach({ places: [{ name: 'Made-up Grill' }] }, { pending: [waiting] }), amend } })
    expect(amend).toHaveBeenCalledTimes(1)
    expect(amend.mock.calls[0].slice(0, 2)).toEqual(['made-up', 's1'])
    expect((amend.mock.calls[0][2] as unknown as { details: Record<string, unknown>; draft: { look: unknown[] } })).toMatchObject({ details: { supervision: 'Made-up Vaad' }, draft: { look: [] } })
    // It isn't drafted a second time, and the run says what it did.
    expect(filedNew).toEqual([])
    expect(out.ok && JSON.stringify(out.check)).toContain('1 waiting in To do is on the list')
    const not = vi.fn(async () => true)
    await runPlaceListWatch(watch, undefined, { reach: { ...reach({ places: [{ name: 'Made-up Grill' }], whole: false }, { pending: [waiting] }), amend: not } })
    expect(not).not.toHaveBeenCalled()
  })

  it('a page that won’t open is said so, and nothing is read', async () => {
    const out = await runPlaceListWatch(watch, undefined, { reach: { ...reach({ places: [] }), open: async () => null } })
    expect(out).toEqual({ ok: false, error: 'Couldn’t open this list' })
    expect(readList).not.toHaveBeenCalled()
  })
})

describe('a list of places that isn’t a certifier’s', () => {
  const shuls = { id: 'shuls', label: 'Shul', pluralLabel: 'Shuls', kind: 'listing', active: true, detailFields: [{ key: 'site', type: 'url', label: 'Website' }] } as unknown as CategoryConfig
  const office = { name: 'Elm Council Office', address: '9 Elm St' }
  const off = vi.fn(async (..._a: unknown[]) => {})
  const run = (places: ListRead['places'], { guide = {}, google = [], named, read = {}, body }: { guide?: Partial<ListGuide>; google?: (PlaceSync & { placeId: string })[]; named?: { name: string; address?: string }[]; read?: Partial<ListRead>; body?: string } = {}) =>
    runPlaceListWatch(
      { ...watch, label: 'Elm Federation', lastCheck: named ? ({ list: { listed: 1, matching: 0, differences: 0, filed: 0, named } } as never) : null },
      undefined,
      {
        full: true,
        of: 'places',
        reach: {
          ...reach({ places, ...read }, { categories: [{ ...eats, kind: 'listing' } as CategoryConfig, shuls], ...guide }, google),
          ...(body ? { open: async () => ({ url: URL_, body }) } : {}),
          listPages: async (_t, ps) => ps.map((p) => (p.name.includes('Office') ? null : 'shuls')),
          fileOff: off as never,
        },
      },
    )
  beforeEach(() => off.mockClear())

  it('puts each place on the page it is for, gives none a certifier, and names what is for no page', async () => {
    const out = await run([{ name: 'Beth Elm', address: '1 Oak Ave' }, office], { google: [{ ...g('1', 'Beth Elm'), types: ['synagogue'] }] })
    expect(readList.mock.calls[0][3]).toBe('places')
    expect(filedNew.map((d) => [d.category, d.name, d.details.supervision, d.source.from])).toEqual([['shuls', 'Beth Elm', undefined, 'Elm Federation’s list, which you gave']])
    const list = out.ok ? out.check!.list! : null
    expect(list).toMatchObject({ noPage: ['Elm Council Office'], named: [{ name: 'Beth Elm', address: '1 Oak Ave' }, office] })
    expect(list!.lost).toBeUndefined()
  })

  it('says nothing of a guide place’s certifier, on it or not', async () => {
    await run([{ name: 'Made-up Grill', address: '1 Elm St' }], { guide: { rows: [row('1', 'Made-up Grill', []), row('2', 'Made-up Bakery', ['Elm Federation'])] } })
    expect([filedNew, filedGone, confirmed]).toEqual([[], [], []])
  })

  const beth = row('5', 'Beth Elm', [], { category: 'shuls' })
  const was = [{ name: 'Beth Elm', address: '5 Elm St' }, { name: 'Shaarei Oak', address: '6 Elm St' }]
  const still = [{ name: 'Shaarei Oak', address: '6 Elm St' }]
  it('proposes removing a guide place that was on it and isn’t now, once', async () => {
    const out = await run(still, { guide: { rows: [beth] }, named: was, body: '<p>Shaarei Oak, 6 Elm St</p>' })
    expect(off).toHaveBeenCalledTimes(1)
    expect(off.mock.calls[0][1]).toBe('5')
    expect(out.ok && out.check!.list!.named).toEqual(still)
    await run(still, { guide: { rows: [beth], earlier: [{ id: 's', status: 'rejected', payload: off.mock.calls[0][3] as Record<string, unknown> }] }, named: was, body: '<p>Shaarei Oak, 6 Elm St</p>' })
    expect(off).toHaveBeenCalledTimes(1)
  })
  it('not when the reading passed over a name still on the page, or read only part', async () => {
    const out = await run(still, { guide: { rows: [beth] }, named: was, body: '<p>Beth Elm. Shaarei Oak, 6 Elm St</p>' })
    await run(still, { guide: { rows: [beth] }, named: was, body: '<p>Shaarei Oak</p>', read: { whole: false } })
    expect(off).not.toHaveBeenCalled()
    // Kept as on the list, so the night it does leave is still told.
    expect(out.ok && out.check!.list!.named).toHaveLength(2)
  })
  it('not when most of the list went at once: the page changed', async () => {
    const rows = ['1', '2', '3', '4', '5'].map((n) => ({ name: `Shul ${n}x`, address: `${n} Elm St` }))
    await run([rows[0]], { guide: { rows: [row('5', 'Shul 5x', [], { category: 'shuls' })] }, named: rows, body: '<p>Shul 1x</p>' })
    expect(off).not.toHaveBeenCalled()
  })
  it('leaves out, by name, a place past where the guide reaches', async () => {
    const far = { at: { lat: 42, lng: -80 } }
    const out = await runPlaceListWatch({ ...watch, label: 'Elm Federation' }, undefined, {
      full: true,
      of: 'places',
      reach: {
        ...reach({ places: [{ name: 'Beth Far', address: '1 Oak Ave' }, { name: 'Off The Map', address: '2 Oak Ave' }] }, { categories: [shuls] }),
        listPages: async (_t, ps) => ps.map(() => 'shuls'),
        drafting: () => ({ search: async (q: string) => (q.startsWith('Beth Far') ? [{ placeId: '1', name: 'Beth Far', address: '1 Oak Ave', ...far }] : q.startsWith('2 Oak') ? [{ placeId: '2', name: '2 Oak Ave', address: '', ...far }] : []), place: async () => null, open: async () => null, follow: async (u: string) => u, findSite: async () => null }) as unknown as DraftReach,
      },
    })
    expect(out.ok && out.check!.list!.tooFar?.toSorted()).toEqual(['Beth Far', 'Off The Map'])
    expect(filedNew).toEqual([])
  })
})
