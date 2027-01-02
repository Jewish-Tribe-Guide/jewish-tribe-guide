import { describe, it, expect, vi } from 'vitest'
import { fillDraft, findGiven, keptAddress, lookAtGiven, type DraftReach, type FoundPlace } from './placeDraftRun'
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
    expect(await findGiven('Made-up Shul', { ...where, waiting: [{ id: 's1', name: 'Made-up Shul (sent)', website: 'http://madeupshul.example' }] }, reach({ places: [shul] }))).toMatchObject({ ok: false, why: 'waiting', name: 'Made-up Shul (sent)', id: 's1' })
  })

  it('what it is can’t be told: the admin is asked which page, and their pick is taken', async () => {
    const shop = google({ placeId: 'p-shop', name: 'Made-up Judaica', types: ['book_store', 'store'] })
    expect(await findGiven('Made-up Judaica', where, reach({ places: [shop] }))).toEqual({ ok: false, why: 'which-page', name: 'Made-up Judaica' })
    expect(await findGiven('Made-up Judaica', { ...where, page: 'restaurant' }, reach({ places: [shop] }))).toMatchObject({ ok: true, found: { kind: 'food', category: { id: 'restaurant' } } })
  })
})

const found = (over: Partial<FoundPlace>): FoundPlace => ({ given: 'x', how: 'name', kind: 'shul', category: shuls, name: 'Made-up Shul', address: '12 Elm St', phone: '(215) 555-0100', website: 'https://madeupshul.example/', place: google({ placeId: 'p', name: 'Made-up Shul', address: '12 Elm St', phone: '(215) 555-0100', website: 'https://madeupshul.example/', types: ['synagogue'] }), home: null, ...over })

// The rehearsal, Dec 24, and the user's "google it, find a primary source
// and then … put it into google maps". Made-up places in the same shapes.
// docs/design.md, step 1: the Add box asks the one identity. Until Dec 25
// it went by Google's id or the website alone.
describe('already in the guide, or waiting: by which place it is', () => {
  const where = (listed: Parameters<typeof findGiven>[1]['listed']) => ({ community, categories: [], listed, waiting: [] })
  const branch = (placeId: string, address: string) => ({ placeId, name: 'Elm Ice', hours: null, phone: null, address, website: 'https://elmice.example/', businessStatus: 'OPERATIONAL', types: ['restaurant'] }) as never

  it('a chain’s second branch is not the first, though they share a name and a website', async () => {
    const r = reach({ places: [branch('g2', '77 Ash Rd, Elmtown')] })
    const got = await findGiven('Elm Ice Ash Rd', where([{ id: 'l1', name: 'Elm Ice', placeId: 'g1', website: 'https://elmice.example/', address: '4 Oak Ave, Elmtown' }]), r)
    expect(got).not.toMatchObject({ why: 'listed' })
  })

  it('a place the guide has with no Google id is still known, by its name and where it is', async () => {
    const r = reach({ places: [branch('g2', '4 Oak Ave, Elmtown')] })
    const got = await findGiven('Elm Ice', where([{ id: 'l1', name: 'Elm Ice', address: '4 Oak Ave, Elmtown' }]), r)
    expect(got).toMatchObject({ ok: false, why: 'listed', id: 'l1' })
  })
})

describe('a name given: the place’s own words, and its own site', () => {
  const neighbour = google({ placeId: 'p-near', name: 'The Rivertown - Elmtown Community Mikvah', address: '5 Oak St, Rivertown, PA 19000, USA', website: 'https://rivertownmikvah.example/', types: [] })
  const site = 'https://ohrmadeup.example/mikvah.html'
  const sitePage = `<html><head><title>Mikvah | Congregation Ohr Madeup of Elmtown</title></head><body>${words}<p>The Ohr Madeup mikvah is at 200 Broadway, Elmtown, PA 19001.</p></body></html>`

  it('Google’s neighbour is not taken for it: with no web search, it is not found', async () => {
    const r = reach({ places: [neighbour] })
    expect(await findGiven('Ohr Madeup Elmtown Mikvah', where, r)).toEqual({ ok: false, why: 'not-found', name: 'Ohr Madeup Elmtown Mikvah' })
    expect(r.place).not.toHaveBeenCalled()
  })

  it('not on Maps: its own site is found by a web search, opened, and says the name; its address is the site’s', async () => {
    const findSite = vi.fn(async () => site)
    const r = reach({ places: [neighbour], pages: { [site]: sitePage }, findSite })
    const got = await findGiven('Ohr Madeup Elmtown Mikvah', where, r)
    expect(findSite).toHaveBeenCalledWith('Ohr Madeup Elmtown Mikvah', 'Made-up City, PA')
    expect(got).toMatchObject({ ok: true, found: { kind: 'mikvah', name: 'Ohr Madeup Elmtown Mikvah', website: site, address: '200 Broadway, Elmtown, PA 19001', place: null, fromItsSite: true } })
    // And the draft says where its address came from, and that Maps hasn't got it.
    if (!got.ok) throw new Error('not found')
    const draft = await fillDraft(got.found, { community }, r)
    expect(draft.draft.sources.address).toEqual({ from: 'site', url: site })
    expect(draft.draft.look).toContainEqual({ key: 'place', label: 'Google Maps', why: 'Not on Google Maps: found by its own website', kind: 'doubt' })
    expect(draft.details?.placeId).toBeUndefined()
  })

  it('a site that doesn’t say the name is not its site', async () => {
    const other = '<html><head><title>Rivertown Community Mikvah</title></head><body>' + words + '<p>5 Oak St, Rivertown, PA 19000</p></body></html>'
    const r = reach({ places: [neighbour], pages: { [site]: other }, findSite: vi.fn(async () => site) })
    expect(await findGiven('Ohr Madeup Elmtown Mikvah', where, r)).toEqual({ ok: false, why: 'not-found', name: 'Ohr Madeup Elmtown Mikvah' })
  })

  it('on Maps with no website: a site found is its own only when it gives Maps’ address', async () => {
    const grill = google({ placeId: 'p-grill', name: 'Madeup Grill', address: '9 Main St, Elmtown, PA 19001, USA', types: ['restaurant'] })
    const its = 'https://madeupgrill.example/'
    const agrees = `<html><head><title>Madeup Grill</title></head><body>${words}<p>9 Main St, Elmtown, PA 19001</p></body></html>`
    const elsewhere = `<html><head><title>Madeup Grill</title></head><body>${words}<p>77 Far Rd, Othertown, OH 44000</p></body></html>`
    const a = await findGiven('Madeup Grill Elmtown', where, reach({ places: [grill], pages: { [its]: agrees }, findSite: vi.fn(async () => its) }))
    expect(a).toMatchObject({ ok: true, found: { website: its, address: '9 Main St, Elmtown, PA 19001, USA', place: { placeId: 'p-grill' } } })
    // A same-named place somewhere else: Maps' place is kept, without a website.
    const b = await findGiven('Madeup Grill Elmtown', where, reach({ places: [grill], pages: { [its]: elsewhere }, findSite: vi.fn(async () => its) }))
    expect(b).toMatchObject({ ok: true, found: { website: null, place: { placeId: 'p-grill' } } })
  })

  it('on Maps with a website: the web is not searched', async () => {
    const findSite = vi.fn(async () => 'https://x.example/')
    const shul = google({ placeId: 'p-shul', name: 'Made-up Shul', address: '12 Elm St, Made-up City, PA', website: 'https://madeupshul.example/', types: ['synagogue'] })
    await findGiven('Made-up Shul', where, reach({ places: [shul], findSite }))
    expect(findSite).not.toHaveBeenCalled()
  })

  it('two witnesses: a place whose own site gives another address is flagged, not trusted', async () => {
    const shul = google({ placeId: 'p-shul', name: 'Made-up Shul', address: '12 Elm St, Made-up City, PA 19000, USA', website: 'https://madeupshul.example/', types: ['synagogue'] })
    const moved = `<html><head><title>Made-up Shul</title></head><body>${words}<p>Find us at 40 Birch Ave, Made-up City, PA 19000</p></body></html>`
    const same = `<html><head><title>Made-up Shul</title></head><body>${words}<p>12 Elm St, Made-up City, PA 19000</p></body></html>`
    const draftWith = async (body: string) => {
      const r = reach({ places: [shul], pages: { 'https://madeupshul.example/': body } })
      const got = await findGiven('Made-up Shul', where, r)
      if (!got.ok) throw new Error('not found')
      return (await fillDraft(got.found, { community }, r)).draft.look.filter((l) => l.key === 'address')
    }
    expect(await draftWith(moved)).toEqual([{ key: 'address', label: 'Address', why: 'Its site gives another: 40 Birch Ave, Made-up City, PA 19000', kind: 'doubt' }])
    expect(await draftWith(same)).toEqual([])
  })
})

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

  // Dec 24: a list of names and towns with no street on it (the Vaad of
  // the Five Towns') was taken for one place.
  it('a certifier’s page of names and towns is a list too, to the look and to the finding', async () => {
    const body = `<title>Made-up Vaad</title><h1>Establishments</h1>${Array.from({ length: 30 }, (_, i) => `<div>Made-up Place ${String.fromCharCode(65 + (i % 26))}${i} ${['Elmtown', 'Oakville'][i % 2]} ${['Meat Restaurant', 'Dairy Pizza', 'Parve Caterer'][i % 3]}</div>`).join('')}`
    const r = reach({ pages: { 'https://towns.example/establishments': body } })
    expect(await lookAtGiven('towns.example/establishments', r.open)).toEqual({ kind: 'list', name: 'Made-up Vaad', about: 30 })
    expect(await findGiven('towns.example/establishments', { community, categories: [], listed: [], waiting: [] }, r)).toMatchObject({ ok: false, why: 'list', name: 'Made-up Vaad' })
    expect(r.search).not.toHaveBeenCalled()
  })

  // Dec 25: a list kept behind a link ("See Complete Listing"), or worded
  // with no street and no Meat or Dairy beside each name, was one place.
  describe('a list the count of addresses doesn’t show: the reader says, checked', () => {
    const where = { community, categories: [], listed: [], waiting: [] }
    const home = '<title>Made-up Council</title><p>We certify establishments across Elmtown.</p><a href="/places">Certified Establishments</a><a href="/files/List-2027.pdf">See Complete Listing</a>'
    const places = '<title>Made-up Council</title><h1>Where to eat</h1><ul><li>Made-up Grill</li><li>Elm Street Bagels</li><li>The Made-up Bakery</li></ul>'
    const site = { 'https://council.example/': home, 'https://council.example/places': places }

    it('a page the reader says is a list is one, to the look and to the finding', async () => {
      const r = reach({ pages: { 'https://council.example/places': places }, pageIs: vi.fn(async () => ({ kind: 'list' as const })) })
      expect(await lookAtGiven('council.example/places', r.open, r.pageIs)).toEqual({ kind: 'list', name: 'Made-up Council', about: 0 })
      expect(await findGiven('council.example/places', where, r)).toMatchObject({ ok: false, why: 'list', home: { url: 'https://council.example/places' } })
      expect(r.search).not.toHaveBeenCalled()
    })

    it('says what the list is of; one it can’t tell is not taken for a certifier’s, or for another', async () => {
      const r = (listOf: () => Promise<'kosher' | 'places' | null>) => reach({ pages: site, pageIs: vi.fn(async () => ({ kind: 'list' as const })), listOf })
      expect(await findGiven('council.example/places', where, r(async () => 'places'))).toMatchObject({ why: 'list', of: 'places' })
      expect(await findGiven('council.example/places', where, r(async () => 'kosher'))).toMatchObject({ why: 'list', of: 'kosher' })
      await expect(findGiven('council.example/places', where, r(async () => null))).rejects.toThrow(/what this list is of/)
    })

    it('a page that links to its list: the linked page is the list, and what is kept and read each night', async () => {
      const pageIs = vi.fn(async (text: string, _links: readonly { url: string; says: string }[]) => (text.includes('Where to eat') ? { kind: 'list' as const } : { kind: 'links' as const, url: 'https://council.example/places', file: false }))
      const r = reach({ pages: site, pageIs })
      expect(await findGiven('council.example', where, r)).toMatchObject({ ok: false, why: 'list', name: 'Made-up Council', home: { url: 'https://council.example/places' } })
      // The reader was handed the page's own links, to choose among.
      expect(pageIs.mock.calls[0][1]).toEqual([{ url: 'https://council.example/places', says: 'Certified Establishments' }, { url: 'https://council.example/files/List-2027.pdf', says: 'See Complete Listing' }])
    })

    // Washington's Vaad's list, Dec 26: named "Kashrus", for its page's title.
    it('the list is named for whose it is, where the page says, and for its title only when nothing does', async () => {
      const pageIs = vi.fn(async () => ({ kind: 'list' as const }))
      const named = reach({ pages: { 'https://council.example/places': places }, pageIs, listOwner: vi.fn(async () => 'Vaad Harabanim of Greater Elmtown') })
      expect(await findGiven('council.example/places', where, named)).toMatchObject({ why: 'list', name: 'Vaad Harabanim of Greater Elmtown' })
      const unnamed = reach({ pages: { 'https://council.example/places': places }, pageIs, listOwner: vi.fn(async () => null) })
      expect(await findGiven('council.example/places', where, unnamed)).toMatchObject({ why: 'list', name: 'Made-up Council', unsaid: true })
      expect(await findGiven('council.example/places', where, named)).not.toHaveProperty('unsaid')
      // Asked with the page's whole title, which can be the only place its keeper is named (Houston, Dec 31).
      const titled = `${places.replace('Made-up Council', 'Kosher in Elmtown – Elmtown Kashruth Association')}`
      const asked = vi.fn(async () => null)
      await findGiven('council.example/places', where, reach({ pages: { 'https://council.example/places': titled }, pageIs, listOwner: asked }))
      expect((asked.mock.calls as unknown as string[][])[0][0]).toContain('Elmtown Kashruth Association')
    })

    it('a linked page that isn’t a list itself leaves the site one place', async () => {
      const r = reach({ pages: site, pageIs: vi.fn(async (text: string) => (text.includes('Where to eat') ? { kind: 'place' as const } : { kind: 'links' as const, url: 'https://council.example/places', file: false })) })
      expect(await lookAtGiven('council.example', r.open, r.pageIs)).toEqual({ kind: 'place', by: 'website', name: 'Made-up Council' })
    })

    // Dec 26: the nightly run reads a list from its file, so the page that
    // links it is kept as the list. Until then: "Its list is a file".
    it('a list that is a file: the page given is the list to keep, since the file’s address changes with each edition', async () => {
      const r = reach({ pages: site, pageIs: vi.fn(async () => ({ kind: 'links' as const, url: 'https://council.example/files/List-2027.pdf', file: true })) })
      expect(await findGiven('council.example', where, r)).toMatchObject({ ok: false, why: 'list', name: 'Made-up Council', home: { url: 'https://council.example/' } })
      expect(r.search).not.toHaveBeenCalled()
    })

    it('a page with many addresses is a list without asking the reader; one place’s site, asked, stays a place', async () => {
      const asked = vi.fn(async () => ({ kind: 'place' as const }))
      const r = reach({ pages, pageIs: asked })
      expect(await lookAtGiven('vaad.example/list', r.open, r.pageIs)).toMatchObject({ kind: 'list', about: 12 })
      expect(asked).not.toHaveBeenCalled()
      expect(await lookAtGiven('madeupshul.example', r.open, r.pageIs)).toEqual({ kind: 'place', by: 'website', name: 'Made-up Shul' })
      expect(asked).toHaveBeenCalledTimes(1)
    })

    it('a reader that fails leaves the page one place, as before', async () => {
      const r = reach({ pages: site, pageIs: vi.fn(async () => { throw new Error('down') }) })
      expect(await lookAtGiven('council.example', r.open, r.pageIs)).toEqual({ kind: 'place', by: 'website', name: 'Made-up Council' })
    })
  })

  it('a calendar is known by its address, unopened; a site that won’t open says so', async () => {
    const r = reach({ pages })
    expect(await lookAtGiven('madeupshul.example/calendar', r.open)).toEqual({ kind: 'calendar' })
    expect(r.open).not.toHaveBeenCalled()
    expect(await lookAtGiven('nowhere.example', r.open)).toEqual({ kind: 'wont-open' })
  })
})

describe('filling the draft', () => {
  // Jan 2: being in a federation's directory certifies nothing.
  it('a restaurant off a list of places isn’t said to be certified by whose list it is', async () => {
    const eat = { ...found({}), kind: 'food' as const, category: food, name: 'Made-up Grill' }
    const fill = (fromList: FoundPlace['fromList']) => fillDraft({ ...eat, fromList }, { community }, reach())
    const url = 'https://fed.example/list'
    expect((await fill({ who: 'Keystone-K', url })).details.kosherCert).toBe('Keystone-K')
    const directory = await fill({ who: '', url, list: 'Keystone-K' })
    expect(directory.details.kosherCert).toBeUndefined()
    expect(directory.source.from).toBe('Keystone-K’s list, which you gave')
    // One whose row does name its certifier is given that one.
    expect((await fill({ who: 'Keystone-K', url, list: 'Elm Federation' })).details.kosherCert).toBe('Keystone-K')
  })

  it('keeps the pages its times were read from on the draft; a draft read from none has none', async () => {
    const page = [{ url: 'https://madeupshul.example/davening', job: 'times' as const }]
    const d = await fillDraft(found({}), { community }, reach({ pages: { 'https://madeupshul.example/': `<title>Made-up Shul</title>${words}` }, readPages: vi.fn(async () => ({ state: 'done' as const, details: { minyanim: [{ id: 'm1' }] }, pages: page })) }))
    expect(d.draft.pages).toEqual(page)
    const none = await fillDraft(found({}), { community }, reach({ pages: { 'https://madeupshul.example/': `<title>Made-up Shul</title>${words}` }, readPages: vi.fn(async () => ({ state: 'none' as const })) }))
    expect(none.draft.pages).toBeUndefined()
  })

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

  // The third Five Towns rehearsal, Dec 25: Anshei Chesed's site posts each
  // week's times and no usual schedule. Its four dated parts were read, and
  // the draft said "No times found on its site" beside them.
  it('a shul whose site posts this week’s times and no usual schedule says that, not that none were found', async () => {
    const r = reach({
      pages: { 'https://madeupshul.example/': words },
      readPages: vi.fn(async () => ({ state: 'done' as const, details: { minyanim: [], minyanim_schedules: [{ id: 'w1', from: '2026-12-25', to: '2026-12-26' }] }, phone: '' })) as never,
    })
    const d = await fillDraft(found({}), { community }, r)
    expect(d.draft.look.find((l) => l.key === 'minyanim')).toEqual({ key: 'minyanim', label: 'Minyanim', why: 'Its site posts each week’s times and no usual schedule', kind: 'blank' })
    expect(d.details.minyanim_schedules).toHaveLength(1)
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

  // Memphis's mikvah (Dec 26): its page is one of an app for many mikvahs,
  // which keeps which one you came for in the browser. Its Hours screen
  // opened on its own is nobody's, and the draft said "No hours found".
  it('a mikvah whose hours are on a screen that only opens from inside its site says so', async () => {
    const m = found({ kind: 'mikvah', category: mikvahs, name: 'Made-up Mikvah', website: 'https://booking.example/madeupmikvah', place: null, home: { url: 'https://booking.example/home', body: words } })
    const d = await fillDraft(m, { community }, reach({ pages: { 'https://booking.example/madeupmikvah': words } }))
    expect(d.draft.look.find((l) => l.key === 'women_s_hours')?.why).toBe('Its hours are on a screen of its site that only opens from inside it. Not read')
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

// A city never read (Memphis, Dec 26): its mikvah's page is one of an app
// for many mikvahs, which shows the page and then calls its address
// "/home". Saved as that, the draft's website led to nobody's page.
describe('the address kept for a place’s own page', () => {
  it('is the one searched for when the site’s app has dropped the page’s own path', () => {
    expect(keptAddress('https://www.booking.example/elmtownmikvah', 'https://www.booking.example/home')).toBe('https://www.booking.example/elmtownmikvah')
  })
  it('is where it ended up otherwise: a site that moved, a page that keeps its path, a home page', () => {
    expect(keptAddress('http://old.example/hours', 'https://new.example/hours')).toBe('https://new.example/hours')
    expect(keptAddress('https://shul.example/mikvah', 'https://www.shul.example/mikvah/')).toBe('https://www.shul.example/mikvah/')
    expect(keptAddress('http://shul.example/', 'https://www.shul.example/welcome')).toBe('https://www.shul.example/welcome')
  })
})
