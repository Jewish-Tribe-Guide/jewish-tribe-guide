import { describe, it, expect, vi } from 'vitest'
import { fillDraft, findGiven, lookAtGiven, type DraftReach, type FoundPlace } from './placeDraftRun'
import type { CategoryConfig } from './categories'
import type { PlaceSync } from './googlePlaces'

// Made-up places throughout: no real shul, restaurant or site.
const page = (id: string, detailFields: Record<string, unknown>[]) => ({ id, label: id, pluralLabel: id, active: true, detailFields }) as unknown as CategoryConfig
const website = { key: 'website', type: 'url', label: 'Website' }
const shuls = page('synagogue', [website, { key: 'denomination', type: 'select', label: 'Denomination', options: [{ value: 'Orthodox', label: 'Orthodox' }, { value: 'Conservative', label: 'Conservative' }] }, { key: 'minyanim', type: 'minyanim', label: 'Minyanim' }])
const food = page('restaurant', [
  { key: 'hours', type: 'hours', label: 'Hours' },
  website,
  { key: 'googleDescription', type: 'textarea', label: 'Description' },
  { key: 's', type: 'text', label: 'Short Description' },
  { key: 't', type: 'select', label: 'Type', options: [{ value: 'Meat', label: 'Meat' }, { value: 'Dairy', label: 'Dairy' }] },
  { key: 'kosherCert', type: 'select', label: 'Kosher Certification', holds: 'hechsher', options: [{ value: 'Keystone-K', label: 'Keystone-K' }] },
  { key: 'minyanim', type: 'minyanim', label: 'Minyanim' },
])
const mikvahs = page('mikvah', [
  { key: 'hours', type: 'hours', label: 'Hours' },
  website,
  { key: 'womenTevillah', type: 'boolean', label: 'Women’s' },
  { key: 'women_s_hours', type: 'hours', label: 'Women’s hours', audienceKey: 'womenTevillah' },
  { key: 'women_s_notes', type: 'textarea', label: 'Women’s notes', audienceKey: 'womenTevillah' },
])
const categories = [food, shuls, mikvahs]
const community = { region: 'Made-up City, PA', name: 'Made-up City', timezone: 'America/New_York', mapCenter: { lat: 40, lng: -75 } }

const google = (over: Partial<PlaceSync> & { placeId: string }): PlaceSync & { placeId: string } => ({ name: null, hours: null, phone: null, address: null, website: null, businessStatus: 'OPERATIONAL', description: null, types: [], ...over })
const words = 'Welcome to our pages. '.repeat(30)

function reach(over: Partial<DraftReach> & { pages?: Record<string, string>; places?: (PlaceSync & { placeId: string })[] } = {}): DraftReach {
  const { pages = {}, places = [], ...rest } = over
  return {
    search: vi.fn(async () => places.map((p) => ({ placeId: p.placeId, name: p.name ?? '', address: p.address ?? '' }))),
    place: vi.fn(async (id) => places.find((p) => p.placeId === id) ?? null),
    open: vi.fn(async (url) => (url in pages ? { url, body: pages[url] } : null)),
    follow: vi.fn(async (url) => url),
    readPages: vi.fn(async () => ({ state: 'none' as const })),
    movement: vi.fn(async () => ({ denomination: '', denominationQuote: '', denominationWhy: '', nusach: '', nusachQuote: '', nusachWhy: '' })),
    short: vi.fn(async () => ({ short: '', from: '', foodType: '', foodTypeQuote: '', foodTypeSaid: '' })),
    ...rest,
  }
}
const where = { community, categories, listed: [], waiting: [] }

describe('finding what was given', () => {
  const shul = google({ placeId: 'p-shul', name: 'Made-up Shul', address: '12 Elm St, Made-up City, PA', phone: '(215) 555-0100', website: 'https://www.madeupshul.example/', types: ['synagogue'] })

  it('a name: Google’s place of that name, on the page for what it is', async () => {
    const r = reach({ places: [shul] })
    const got = await findGiven('Made-up Shul', where, r)
    expect(got).toMatchObject({ ok: true, found: { how: 'name', kind: 'shul', category: { id: 'synagogue' }, name: 'Made-up Shul', address: '12 Elm St, Made-up City, PA', website: 'https://www.madeupshul.example/' } })
    expect(r.search).toHaveBeenCalledWith('Made-up Shul Made-up City, PA')
  })

  it('a name Google gives another place for is not found', async () => {
    expect(await findGiven('Somewhere Else Entirely', where, reach({ places: [shul] }))).toEqual({ ok: false, why: 'not-found', name: 'Somewhere Else Entirely' })
  })

  it('a website: named by its own pages, and Google’s place only when its website is this one', async () => {
    const pages = { 'https://madeupshul.example/': `<title>Home | Made-up Shul</title>${words}` }
    const got = await findGiven('madeupshul.example', where, reach({ pages, places: [shul] }))
    expect(got).toMatchObject({ ok: true, found: { how: 'website', name: 'Made-up Shul', place: { placeId: 'p-shul' }, home: { url: 'https://madeupshul.example/' } } })
    // A place of the same name with another website is another place: it isn't taken.
    const other = await findGiven('madeupshul.example', { ...where, page: 'synagogue' }, reach({ pages, places: [{ ...shul, website: 'https://another.example/' }] }))
    expect(other).toMatchObject({ ok: true, found: { place: null, address: '', website: 'https://madeupshul.example/' } })
  })

  it('a place Google has under another web address is taken when this site gives Google’s address, or that address leads here', async () => {
    const old = { ...shul, website: 'http://www.oldname.example/' }
    const at = { 'https://madeupshul.example/': `<title>Made-up Shul</title>${words} Join us at 12 Elm Street, Made-up City.` }
    expect(await findGiven('madeupshul.example', where, reach({ pages: at, places: [old] }))).toMatchObject({ ok: true, found: { place: { placeId: 'p-shul' }, address: '12 Elm St, Made-up City, PA' } })
    const silent = { 'https://madeupshul.example/': `<title>Made-up Shul</title>${words}` }
    const follows = reach({ pages: silent, places: [old], follow: vi.fn(async () => 'https://madeupshul.example/welcome') })
    expect(await findGiven('madeupshul.example', where, follows)).toMatchObject({ ok: true, found: { place: { placeId: 'p-shul' } } })
    // Its name alone isn't enough: the same name at another address, with a site that leads elsewhere.
    expect(await findGiven('madeupshul.example', { ...where, page: 'synagogue' }, reach({ pages: silent, places: [old] }))).toMatchObject({ ok: true, found: { place: null } })
  })

  it('a shul Google files as a church is a shul, by its name', async () => {
    const church = google({ placeId: 'p-c', name: 'Congregation Made-up', types: ['church', 'place_of_worship'] })
    expect(await findGiven('Congregation Made-up', where, reach({ places: [church] }))).toMatchObject({ ok: true, found: { kind: 'shul' } })
    // A church that isn't one is asked about, not guessed.
    const other = google({ placeId: 'p-o', name: 'Made-up Chapel', types: ['church', 'place_of_worship'] })
    expect(await findGiven('Made-up Chapel', where, reach({ places: [other] }))).toEqual({ ok: false, why: 'which-page', name: 'Made-up Chapel' })
  })

  it('a website that won’t open, a place that has closed, a Maps link naming nothing', async () => {
    expect(await findGiven('gone.example', where, reach())).toEqual({ ok: false, why: 'wont-open' })
    expect(await findGiven('Made-up Shul', where, reach({ places: [{ ...shul, businessStatus: 'CLOSED_PERMANENTLY' }] }))).toEqual({ ok: false, why: 'closed', name: 'Made-up Shul' })
    expect(await findGiven('https://www.google.com/maps/@39.9,-75.1,17z', where, reach())).toEqual({ ok: false, why: 'maps-link' })
  })

  it('a short Maps link is followed to the place it names', async () => {
    const r = reach({ places: [shul], follow: vi.fn(async () => 'https://www.google.com/maps/place/Made-up+Shul/@39.9,-75.1,17z') })
    expect(await findGiven('https://maps.app.goo.gl/AbCd', where, r)).toMatchObject({ ok: true, found: { how: 'maps', name: 'Made-up Shul' } })
  })

  it('a place the guide has, or one waiting in To do, isn’t drafted again', async () => {
    expect(await findGiven('Made-up Shul', { ...where, listed: [{ id: 'l1', name: 'Made-up Shul', placeId: 'p-shul' }] }, reach({ places: [shul] }))).toEqual({ ok: false, why: 'listed', name: 'Made-up Shul', id: 'l1' })
    expect(await findGiven('Made-up Shul', { ...where, waiting: [{ id: 's1', name: 'Made-up Shul (sent)', website: 'http://madeupshul.example' }] }, reach({ places: [shul] }))).toEqual({ ok: false, why: 'waiting', name: 'Made-up Shul (sent)', id: 's1' })
  })

  it('what it is can’t be told: the admin is asked which page, and their pick is taken', async () => {
    const shop = google({ placeId: 'p-shop', name: 'Made-up Judaica', types: ['book_store', 'store'] })
    expect(await findGiven('Made-up Judaica', where, reach({ places: [shop] }))).toEqual({ ok: false, why: 'which-page', name: 'Made-up Judaica' })
    expect(await findGiven('Made-up Judaica', { ...where, page: 'restaurant' }, reach({ places: [shop] }))).toMatchObject({ ok: true, found: { kind: 'food', category: { id: 'restaurant' } } })
  })
})

const found = (over: Partial<FoundPlace>): FoundPlace => ({ given: 'x', how: 'name', kind: 'shul', category: shuls, name: 'Made-up Shul', address: '12 Elm St', phone: '(215) 555-0100', website: 'https://madeupshul.example/', place: google({ placeId: 'p', name: 'Made-up Shul', address: '12 Elm St', phone: '(215) 555-0100', website: 'https://madeupshul.example/', types: ['synagogue'] }), home: null, ...over })

describe('what a thing given would be taken for, before it’s sent', () => {
  const streets = Array.from({ length: 12 }, (_, i) => `<p>Made-up Place ${i} at ${100 + i} Oak Street</p>`).join('')
  const pages = {
    'https://vaad.example/list': `<html><head><title>Made-up Vaad</title></head><body>${streets}</body></html>`,
    'https://madeupshul.example/': '<html><head><title>Made-up Shul</title></head><body><p>We are at 12 Elm Street.</p></body></html>',
  }

  it('a name or a Maps link is a place, and nothing is opened or asked', async () => {
    const r = reach({ pages })
    expect(await lookAtGiven('Made-up Grill', r.open)).toEqual({ kind: 'place', by: 'name' })
    expect(await lookAtGiven('https://maps.app.goo.gl/abc', r.open)).toEqual({ kind: 'place', by: 'maps' })
    expect(await lookAtGiven('  ', r.open)).toBeNull()
    expect(r.open).not.toHaveBeenCalled()
    expect(r.search).not.toHaveBeenCalled()
  })

  it('a website is opened: many addresses is a list with about how many, one is a place', async () => {
    const r = reach({ pages })
    expect(await lookAtGiven('vaad.example/list', r.open)).toEqual({ kind: 'list', name: 'Made-up Vaad', about: 12 })
    expect(await lookAtGiven('madeupshul.example', r.open)).toEqual({ kind: 'place', by: 'website', name: 'Made-up Shul' })
    expect(r.search).not.toHaveBeenCalled()
  })

  it('a calendar is known by its address, unopened; a site that won’t open says so', async () => {
    const r = reach({ pages })
    expect(await lookAtGiven('madeupshul.example/calendar', r.open)).toEqual({ kind: 'calendar' })
    expect(r.open).not.toHaveBeenCalled()
    expect(await lookAtGiven('nowhere.example', r.open)).toEqual({ kind: 'wont-open' })
  })
})

describe('filling the draft', () => {
  it('a shul: Google’s facts, its times and movement from its site, and a blank said as a blank', async () => {
    const pages = { 'https://madeupshul.example/': `<title>Made-up Shul</title><img class="logo" src="/logo.png" alt="Made-up Shul logo">${words}<a href="/about">About us</a>`, 'https://madeupshul.example/about': `About. ${words}` }
    const r = reach({
      pages,
      readPages: vi.fn(async () => ({ state: 'done' as const, details: { minyanim: [{ id: 'm1' }] } })),
      movement: vi.fn(async () => ({ denomination: 'Orthodox', denominationQuote: 'an Orthodox congregation', denominationWhy: '', nusach: '', nusachQuote: '', nusachWhy: '' })),
    })
    const d = await fillDraft(found({}), { community }, r)
    expect(d).toMatchObject({ category: 'synagogue', name: 'Made-up Shul', address: '12 Elm St', phone: '(215) 555-0100', anchorId: 'community' })
    expect(d.details).toMatchObject({ placeId: 'p', website: 'https://madeupshul.example/', minyanim: [{ id: 'm1' }], denomination: 'Orthodox', googleAutofill: { name: 'Made-up Shul', website: 'https://madeupshul.example/' } })
    expect(d.draft.sources).toMatchObject({ address: { from: 'google' }, phone: { from: 'google' }, website: { from: 'google' }, minyanim: { from: 'site' }, denomination: { from: 'site', quote: 'an Orthodox congregation' } })
    expect(d.draft.look).toEqual([])
    expect(d.draft.logo).toBe('https://madeupshul.example/logo.png')
    expect(d.source).toMatchObject({ readBy: 'ai', from: 'a name you gave' })
    // The reader was given the About page too.
    expect(vi.mocked(r.movement).mock.calls[0][0].parts).toHaveLength(2)
  })

  it('a shul whose site gives no times and says no movement: both to look at, with why', async () => {
    const d = await fillDraft(found({}), { community }, reach({ pages: { 'https://madeupshul.example/': words } }))
    expect(d.draft.look).toEqual([
      { key: 'minyanim', label: 'Minyanim', why: 'No times found on its site', kind: 'blank' },
      { key: 'denomination', label: 'Denomination', why: 'Its site doesn’t say', kind: 'blank' },
    ])
    expect(d.details.minyanim).toBeUndefined()
  })

  it('a site that won’t open is said once, and nothing is made up for it', async () => {
    const r = reach()
    const d = await fillDraft(found({}), { community }, r)
    expect(d.draft.look[0]).toEqual({ key: 'website', label: 'Website', why: 'It wouldn’t open, so nothing was read from it', kind: 'doubt' })
    expect(d.draft.look.map((l) => l.why)).toContain('Its website wouldn’t open')
    expect(r.readPages).not.toHaveBeenCalled()
    expect(r.movement).not.toHaveBeenCalled()
  })

  it('a place that calls itself Messianic is flagged, and nothing of a shul’s is drafted', async () => {
    const r = reach({ pages: { 'https://madeupshul.example/': `${words} We are a Messianic Jewish congregation.` } })
    const d = await fillDraft(found({}), { community }, r)
    expect(d.draft.notAShul).toBeTruthy()
    expect(d.draft.look[0]).toEqual({ key: 'kind', label: 'Not a shul?', why: 'It calls itself Messianic', kind: 'doubt' })
    expect(r.readPages).not.toHaveBeenCalled()
  })

  const grill = (over: Partial<FoundPlace> = {}) =>
    found({ kind: 'food', category: food, name: 'Made-up Grill', website: 'https://madeupgrill.example/', place: google({ placeId: 'g', name: 'Made-up Grill', website: 'https://madeupgrill.example/', hours: { mon: [] } as never, description: 'A grill.', types: ['restaurant'] }), ...over })
  const grillHome = `${words} We are under the supervision of Keystone-K. ${words}`
  const short = vi.fn(async () => ({ short: 'Steaks and burgers', from: 'site', foodType: 'Meat', foodTypeQuote: 'glatt kosher meat', foodTypeSaid: 'Meat' }))

  it('a food place: its certifier only once the agency’s own list names it', async () => {
    const pages = { 'https://madeupgrill.example/': grillHome, 'https://keystone-k.org/establishments/': `${words} Restaurants: Made-up Grill, 4 Oak Ave.` }
    const r = reach({ pages, short })
    const d = await fillDraft(grill(), { community }, r)
    expect(d.details).toMatchObject({ kosherCert: 'Keystone-K', s: 'Steaks and burgers', t: 'Meat', hours: { mon: [] }, googleDescription: 'A grill.' })
    expect(d.draft.sources.kosherCert).toMatchObject({ from: 'list', url: 'https://keystone-k.org/establishments/' })
    expect(d.draft.sources.t).toMatchObject({ from: 'site', quote: 'glatt kosher meat' })
    expect(d.draft.look).toEqual([])
    // A restaurant's page isn't read for davening times, though Food has a minyanim field.
    expect(r.readPages).not.toHaveBeenCalled()
  })

  it('its own site saying so, with the agency’s list not naming it, is something to look at', async () => {
    const pages = { 'https://madeupgrill.example/': grillHome, 'https://keystone-k.org/establishments/': `${words} Restaurants: Another Place.` }
    const d = await fillDraft(grill(), { community }, reach({ pages, short }))
    expect(d.details.kosherCert).toBe('Keystone-K')
    expect(d.draft.sources.kosherCert.from).toBe('site')
    expect(d.draft.look).toEqual([{ key: 'kosherCert', label: 'Kosher Certification', why: 'Its site says Keystone-K; not found on their list', kind: 'doubt' }])
  })

  it('a certifier that isn’t one of the page’s choices is never written', async () => {
    const pages = { 'https://madeupgrill.example/': `${words} We are under the supervision of Somewhere Vaad. ${words}` }
    const d = await fillDraft(grill(), { community }, reach({ pages, short }))
    expect(d.details.kosherCert).toBeUndefined()
    expect(d.draft.look).toEqual([{ key: 'kosherCert', label: 'Kosher Certification', why: 'Its site says Somewhere Vaad, which isn’t one of this page’s choices', kind: 'doubt' }])
  })

  it('a food place with no website: Google’s facts, and the rest blank with why', async () => {
    const d = await fillDraft(grill({ website: null, place: google({ placeId: 'g', name: 'Made-up Grill', types: ['restaurant'] }) }), { community }, reach())
    expect(d.draft.look.map((l) => `${l.label}: ${l.why}`)).toEqual(['Website: Google has none', 'Kosher Certification: No website to read', 'Short Description: No website to read', 'Type: No website to read'])
  })

  it('a mikvah: the hours its site gives, and that section switched on', async () => {
    const m = found({ kind: 'mikvah', category: mikvahs, name: 'Made-up Mikvah', website: 'https://madeupmikvah.example/', place: google({ placeId: 'm', name: 'Made-up Mikvah', website: 'https://madeupmikvah.example/' }) })
    const pages = { 'https://madeupmikvah.example/': words }
    const d = await fillDraft(m, { community }, reach({ pages, readPages: vi.fn(async () => ({ state: 'done' as const, details: { women_s_notes: 'By appointment, 48 hours ahead' } })) }))
    expect(d.details).toMatchObject({ womenTevillah: true, women_s_notes: 'By appointment, 48 hours ahead' })
    expect(d.draft.look).toEqual([])
    const none = await fillDraft(m, { community }, reach({ pages }))
    expect(none.draft.look).toEqual([{ key: 'women_s_hours', label: 'Hours', why: 'No hours found on its site', kind: 'blank' }])
    expect(none.details.womenTevillah).toBeUndefined()
  })

  it('a place Google doesn’t have is said so, first', async () => {
    const d = await fillDraft(found({ how: 'website', place: null, address: '', phone: '' }), { community }, reach({ pages: { 'https://madeupshul.example/': words } }))
    expect(d.draft.look[0]).toEqual({ key: 'place', label: 'Google Maps', why: 'No place there has this website', kind: 'doubt' })
    expect(d.details.placeId).toBeUndefined()
    expect(d.draft.sources.website).toEqual({ from: 'sender' })
  })

  it('a reader that throws leaves its fact blank', async () => {
    const r = reach({ pages: { 'https://madeupshul.example/': words }, readPages: vi.fn(async () => { throw new Error('down') }), movement: vi.fn(async () => { throw new Error('down') }) })
    const d = await fillDraft(found({}), { community }, r)
    expect(d.draft.look.map((l) => l.why)).toEqual(['Its pages couldn’t be read', 'Its site doesn’t say'])
  })
})
