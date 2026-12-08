import { describe, expect, it } from 'vitest'
import { filterPlaces, placeCounts, placeLine, placeShows, sharedNames, streetOf, type AdminPlace, type DatedPage } from './adminPlaces'

const place = (over: Partial<AdminPlace> = {}): AdminPlace => ({
  id: over.name ?? 'p',
  name: 'Goldie',
  category: 'food',
  status: 'approved',
  hasAddress: true,
  changedAt: new Date(2026, 9, 17, 12).toISOString(),
  listing: { id: 'p', category: 'food', name: 'Goldie', anchorId: 'all', distance: 0, address: '1 Main St' },
  ...over,
})

const places = [
  place({ name: 'Goldie' }),
  place({ name: 'Base Philadelphia', category: 'networking', hasAddress: false }),
  place({ name: 'Café Olé', category: 'food' }),
  place({ name: 'Old Deli', status: 'archived' }),
  place({ name: 'Gelbstein’s', hidden: true }),
]

describe('placeCounts', () => {
  it('counts on the site, missing an address, and archived', () => {
    expect(placeCounts(places)).toEqual({ site: 3, past: 0, 'no-address': 1, hidden: 1, archived: 1 })
  })
  it('counts within a category', () => {
    expect(placeCounts(places, 'food')).toEqual({ site: 2, past: 0, 'no-address': 0, hidden: 1, archived: 1 })
  })
})

describe('filterPlaces', () => {
  const names = (ps: AdminPlace[]) => ps.map((p) => p.name)
  it('lists what’s on the site by name, with no archived ones', () => {
    expect(names(filterPlaces(places, { show: 'site' }))).toEqual(['Base Philadelphia', 'Café Olé', 'Goldie'])
  })
  it('Archived is a filter like the others', () => {
    expect(names(filterPlaces(places, { show: 'archived' }))).toEqual(['Old Deli'])
    expect(names(filterPlaces(places, { show: 'no-address' }))).toEqual(['Base Philadelphia'])
  })
  // Hidden (board S3): off the site, not archived. It is in neither On the
  // site nor No address, whatever its address.
  it('Hidden lists the places switched off the site, and only there', () => {
    expect(names(filterPlaces(places, { show: 'hidden' }))).toEqual(['Gelbstein’s'])
    const noAddress = [...places, place({ name: 'Hidden, no address', hidden: true, hasAddress: false })]
    expect(names(filterPlaces(noAddress, { show: 'no-address' }))).toEqual(['Base Philadelphia'])
    expect(names(filterPlaces(noAddress, { show: 'hidden' }))).toEqual(['Gelbstein’s', 'Hidden, no address'])
  })

  it('finds by any part of the name, ignoring case and accents, within a category', () => {
    expect(names(filterPlaces(places, { show: 'site', query: 'cafe ole' }))).toEqual(['Café Olé'])
    expect(names(filterPlaces(places, { show: 'site', category: 'networking' }))).toEqual(['Base Philadelphia'])
    expect(names(filterPlaces(places, { show: 'site', category: 'networking', query: 'gold' }))).toEqual([])
  })
})

describe('placeLine', () => {
  it('says nothing unless something is wrong or it was archived', () => {
    expect(placeLine(place())).toBe('')
    expect(placeLine(place({ hasAddress: false }))).toBe('No address')
    expect(placeLine(place({ status: 'archived' }))).toBe('Archived Oct 17')
  })

  // ACME ×2, GIANT ×3, Dottie's ×4 looked identical (Nov 18 review): a
  // place whose name another has says its street, and only then.
  it('says its street when another place has its name', () => {
    expect(placeLine(place(), true)).toBe('1 Main St')
    expect(placeLine(place({ status: 'archived' }), true)).toBe('1 Main St · Archived Oct 17')
    expect(placeLine(place({ hasAddress: false, listing: { ...place().listing, address: '' } }), true)).toBe('No address')
  })
})

describe('sharedNames', () => {
  it('finds the names more than one place has, whatever their case or spacing', () => {
    const names = sharedNames([place({ name: 'ACME' }), place({ name: 'Acme ' }), place({ name: 'Goldie' })])
    expect(names.has('acme')).toBe(true)
    expect(names.has('goldie')).toBe(false)
  })
})

describe('streetOf', () => {
  it('is the address up to its first comma', () => {
    expect(streetOf('1 Main St, Philadelphia, PA 19103')).toBe('1 Main St')
    expect(streetOf('')).toBe('')
    expect(streetOf(undefined)).toBe('')
  })
})

describe('a page of dated things in Places (board N7)', () => {
  const dated: DatedPage = { whenKey: 'when', hostKeys: ['by'], today: '2026-12-05' }
  const ev = (name: string, date: string | null, over: Partial<AdminPlace> = {}) =>
    place({
      name,
      category: 'events',
      listing: { id: name, category: 'events', name, anchorId: 'all', distance: 0, address: 'Rittenhouse Square, Philadelphia', when: date ? { date } : null, by: { id: 'c', name: 'Chabad' } },
      ...over,
    })
  const evs = [ev('Carnival', '2026-12-13'), ev('Menorah', '2026-12-06'), ev('Today', '2026-12-05'), ev('Gone', '2026-12-01'), ev('Older', '2026-11-20'), ev('Undated', null)]

  it('the Show menu is Coming up, Past, No address, Hidden, Archived', () => {
    expect(placeShows(dated).map((s) => s.label)).toEqual(['Coming up', 'Past', 'No address', 'Hidden', 'Archived'])
    expect(placeShows(null).map((s) => s.label)).toEqual(['On the site', 'No address', 'Hidden', 'Archived'])
  })

  it('Coming up is soonest first, today’s included, the undated last; Past is latest first', () => {
    expect(filterPlaces(evs, { show: 'site', category: 'events', dated }).map((p) => p.name)).toEqual(['Today', 'Menorah', 'Carnival', 'Undated'])
    expect(filterPlaces(evs, { show: 'past', category: 'events', dated }).map((p) => p.name)).toEqual(['Gone', 'Older'])
    expect(placeCounts(evs, 'events', dated)).toMatchObject({ site: 4, past: 2 })
  })

  it('there is no Past on another page', () => {
    expect(filterPlaces(evs, { show: 'past' })).toEqual([])
  })

  it('a row says its day, where, and who’s putting it on', () => {
    expect(placeLine(ev('Menorah', '2026-12-06'), false, dated)).toBe('Sun, Dec 6 · Rittenhouse Square · Hosted by Chabad')
    expect(placeLine(ev('Undated', null, { hasAddress: false }), false, dated)).toBe('No date · No address · Hosted by Chabad')
  })
})
