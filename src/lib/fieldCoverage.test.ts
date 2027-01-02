import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import type { CategoryConfig } from './categories'
import { placeCoverage, type CoverageIn, type PlaceCoverage } from './fieldCoverage'

/** What nothing checks, and why, on one line: "Not checked: menu (no menu online), phone". */
const notCheckedLine = (c: Pick<PlaceCoverage, 'notWatched' | 'notCheckedWhy'>) =>
  `Not checked: ${c.notWatched.map((label, i) => (c.notCheckedWhy?.[i] ? `${label} (${c.notCheckedWhy[i]})` : label)).join(', ')}`

const NONE: CoverageIn = { google: [], times: [], hours: [], sites: [], dishes: [], hospitals: [], kosher: [], links: [], off: [] }
const on = { watch: { active: true } }
const google = (id: string, fields: Record<string, string>) => [{ id, fields: Object.entries(fields).map(([field, kind]) => ({ field, by: { kind } })) }] as never

const shul = makeCategory({
  id: 'synagogue',
  kind: 'listing',
  hasAddress: true,
  hasPhone: true,
  detailFields: [
    { key: 'minyanim', label: 'Minyanim', type: 'minyanim' },
    { key: 'website', label: 'Website', type: 'url' },
    { key: 'email', label: 'Email', type: 'text' },
    { key: 'about', label: 'About', type: 'textarea' },
  ],
} as Partial<CategoryConfig>)
const food = makeCategory({ id: 'restaurant', kind: 'listing', hasPhone: true, detailFields: [{ key: 'hours', label: 'Hours', type: 'hours' }, { key: 'kosherCert', label: 'Hechsher', type: 'select' }] } as Partial<CategoryConfig>)
const listing = { id: 'a', phone: '215', website: 'https://x.org', email: 'a@x.org', about: 'Warm.' }

describe('what checks each thing on a place', () => {
  it('a shul with no times page: its times aren’t watched, and come first', () => {
    const c = placeCoverage(listing, shul, { ...NONE, google: google('a', { phone: 'google', website: 'google' }) })
    expect(c.notWatched[0]).toBe('minyan times')
    expect(c.mainMissing).toBe(true)
    expect(notCheckedLine(c)).toBe('Not checked: minyan times, email')
  })

  it('a place shows up for what isn’t checked even when its main thing is', () => {
    const c = placeCoverage({ ...listing, phone: '' }, shul, { ...NONE, times: [{ id: 'a', pages: [on] }], google: google('a', { website: 'nothing' }) })
    expect(c.mainMissing).toBe(false)
    // The page read for times also gives its email.
    expect(c.notWatched).toEqual(['website'])
  })

  // Descriptions, notes and photos don't go out of date in a way a watch reads.
  it('never counts a description, and a blank phone or email isn’t missing', () => {
    const c = placeCoverage({ id: 'a' }, shul, { ...NONE, times: [{ id: 'a', pages: [on] }] })
    expect(c.fields.map((f) => f.key)).toEqual(['times'])
    expect(c.notWatched).toEqual([])
  })

  it('a field you keep yourself, as on a place marked Not on Google, is not watched', () => {
    const c = placeCoverage({ id: 'a', phone: '215' }, food, { ...NONE, google: google('a', { phone: 'you' }) })
    expect(c.notWatched).toContain('phone')
  })

  it('a job turned off checks nothing, and what it checked is not watched', () => {
    const input = { ...NONE, times: [{ id: 'a', pages: [on] }], google: google('a', { phone: 'google' }) }
    expect(placeCoverage({ id: 'a', phone: '215' }, shul, input).notWatched).toEqual([])
    expect(placeCoverage({ id: 'a', phone: '215' }, shul, { ...input, off: ['times'] }).notWatched).toContain('minyan times')
    expect(placeCoverage({ id: 'a', phone: '215' }, shul, { ...input, off: ['google', 'times', 'sites', 'hours'] }).notWatched).toContain('phone')
  })

  it('a stopped page reads nothing', () => {
    expect(placeCoverage({ id: 'a' }, shul, { ...NONE, times: [{ id: 'a', pages: [{ watch: { active: false } }] }] }).notWatched).toEqual(['minyan times'])
  })

  // The user, Nov 3: To do is what to act on, Places how things stand. Each
  // way out of a broken check lands here as Not checked, saying why.
  describe('a check stopped from To do is Not checked, with why', () => {
    const kosher = [{ id: 'a', on: [{ list: 'kcl', who: 'KCL' }] }]
    it('No menu online, though it has no menu link', () => {
      const c = placeCoverage({ id: 'a' }, food, { ...NONE, kosher, dishes: [{ id: 'a', menuUrl: null, reading: { status: 'no_menu' } }] })
      expect(notCheckedLine(c)).toBe('Not checked: menu (no menu online)')
    })
    // The user, Nov 4 (note 8): "no menu online feels sort of misleading
    // because there is a menu online for almost all of these it's just that
    // the menu can't read", and one that can't be read showed as kept by
    // its website when nothing was reading it.
    it('a menu that can’t be read, or was stopped as one, says so', () => {
      const watched = { menuUrl: 'https://order.toasttab.com/x', menuWatch: { active: true } }
      const failed = placeCoverage({ id: 'a' }, food, { ...NONE, kosher, dishes: [{ id: 'a', ...watched, reading: { status: 'failed', readAt: '2026-11-03T07:00:00Z' } }] })
      expect(notCheckedLine(failed)).toBe('Not checked: menu (can’t be read)')
      const stopped = placeCoverage({ id: 'a' }, food, { ...NONE, kosher, dishes: [{ id: 'a', ...watched, reading: { status: 'no_menu', note: 'Can’t be read' } }] })
      expect(notCheckedLine(stopped)).toBe('Not checked: menu (can’t be read)')
      // Its dishes given by hand since: checked, as before.
      const given = placeCoverage({ id: 'a' }, food, { ...NONE, kosher, dishes: [{ id: 'a', ...watched, menuAt: '2026-11-04T07:00:00Z', reading: { status: 'failed', readAt: '2026-11-03T07:00:00Z' } }] })
      expect(given.notWatched).toEqual([])
    })
    it('Not on Google', () => {
      const c = placeCoverage({ id: 'a', phone: '215' }, food, { ...NONE, kosher, google: [{ id: 'a', notOnGoogle: '2026-11-01', fields: [{ field: 'phone', by: { kind: 'you' } }] }] as never })
      expect(notCheckedLine(c)).toBe('Not checked: phone (not on Google)')
    })
    it('Stop reading it: a stopped page, menu or Refuah page', () => {
      expect(notCheckedLine(placeCoverage({ id: 'a' }, shul, { ...NONE, times: [{ id: 'a', pages: [{ watch: { active: false } }] }] }))).toBe('Not checked: minyan times (stopped reading)')
      // As the job sends a stopped page: among `stopped`, not `pages`
      // (Chabad of the Main Line, Nov 4).
      expect(notCheckedLine(placeCoverage({ id: 'a' }, shul, { ...NONE, times: [{ id: 'a', pages: [], stopped: [{ watch: { active: false } }] }] }))).toBe('Not checked: minyan times (stopped reading)')
      const menu = placeCoverage({ id: 'a' }, food, { ...NONE, kosher, dishes: [{ id: 'a', menuUrl: 'https://m.example', menuWatch: { active: false } }] })
      expect(notCheckedLine(menu)).toBe('Not checked: menu (stopped reading)')
      const hospital = makeCategory({ id: 'hospital', kind: 'listing', hasPhone: false, detailFields: [{ key: 'liaisons', type: 'contacts', label: 'Liaisons' }] } as Partial<CategoryConfig>)
      expect(notCheckedLine(placeCoverage({ id: 'a' }, hospital, { ...NONE, hospitals: [{ id: 'a', watch: { active: true }, notOnRefuah: true }] }))).toBe('Not checked: hospital contacts (not on Refuah)')
    })
    it('a job turned off says so; never set up says nothing more', () => {
      const input = { ...NONE, times: [{ id: 'a', pages: [on] }], off: ['times' as const] }
      expect(notCheckedLine(placeCoverage({ id: 'a' }, shul, input))).toBe('Not checked: minyan times (its job is off)')
      expect(notCheckedLine(placeCoverage({ id: 'a' }, shul, NONE))).toBe('Not checked: minyan times')
    })
  })

  it('a food place’s hechsher is its main thing, checked by the certifier’s list', () => {
    expect(placeCoverage({ id: 'a' }, food, NONE)).toMatchObject({ notWatched: ['hechsher'], mainMissing: true })
    const c = placeCoverage({ id: 'a' }, food, { ...NONE, kosher: [{ id: 'a', on: [{ list: 'kcl', who: 'KCL' }] }] })
    expect(c.sources).toEqual(['certifier'])
  })
})

describe('the kosher lists that check it', () => {
  it('by name, once each, and none while the job is off', () => {
    const on = [{ id: 'a', on: [{ list: 'kcl', who: 'KCL' }, { list: 'keystone', who: 'Keystone-K' }, { list: 'kcl', who: 'KCL' }] }]
    expect(placeCoverage({ id: 'a' }, food, { ...NONE, kosher: on }).lists).toEqual(['KCL’s list', 'Keystone-K’s list'])
    expect(placeCoverage({ id: 'a' }, food, { ...NONE, kosher: on, off: ['kosher'] }).lists).toEqual([])
  })
})

// Not checked is every field a watch could read that nothing is reading
// (the user, Dec 1), not a fixed list: an eruv's status and map, a link.
describe('every field a watch could read', () => {
  const eruvPage = makeCategory({
    id: 'eruv',
    kind: 'listing',
    hasPhone: false,
    detailFields: [
      { key: 'status', label: 'Status', type: 'eruvStatus' },
      { key: 'map', label: 'Map', type: 'mapLine' },
      { key: 'rav', label: 'Certified by', type: 'text' },
    ],
  } as Partial<CategoryConfig>)
  const eruv = { id: 'e', map: 'https://maps.example/e.kml', rav: 'Rabbi A' }
  const read = { ids: ['e'], page: true, email: false, map: true }

  it('an eruv with no status page or emails: its status, first', () => {
    const c = placeCoverage(eruv, eruvPage, { ...NONE, eruvs: [{ ...read, page: false }] })
    expect(notCheckedLine(c)).toBe('Not checked: status')
    expect(c.mainMissing).toBe(true)
  })

  it('an eruv whose status and map are read is checked; its emails count', () => {
    expect(placeCoverage(eruv, eruvPage, { ...NONE, eruvs: [read] }).notWatched).toEqual([])
    expect(placeCoverage(eruv, eruvPage, { ...NONE, eruvs: [{ ...read, page: false, email: true }] }).notWatched).toEqual([])
    expect(placeCoverage(eruv, eruvPage, { ...NONE, eruvs: [{ ...read, map: false }] }).notWatched).toEqual(['map'])
  })

  it('the eruv watch off checks nothing', () => {
    expect(notCheckedLine(placeCoverage(eruv, eruvPage, { ...NONE, eruvs: [read], off: ['eruvs'] }))).toBe('Not checked: status (its job is off), map (its job is off)')
  })

  it('an eruv’s website watch reads its hotline, website and alerts link', () => {
    const page = makeCategory({ id: 'eruv', kind: 'listing', hasPhone: false, detailFields: [{ key: 'status', label: 'Status', type: 'eruvStatus' }, { key: 'hotline', label: 'Hotline', type: 'tel' }, { key: 'website', label: 'Website', type: 'url' }, { key: 'alerts', label: 'Email alerts', type: 'url' }] } as Partial<CategoryConfig>)
    const place = { id: 'e', hotline: '215-555-0100', website: 'https://eruv.org/', alerts: 'https://eruv.org/signup' }
    const c = placeCoverage(place, page, { ...NONE, eruvs: [{ ...read, map: false, site: true }] })
    expect(c.notWatched).toEqual([])
    expect(c.fields.find((f) => f.key === 'hotline')?.by).toEqual(['website'])
    // Without it, or with the eruv job off, nothing reads them.
    expect(placeCoverage(place, page, { ...NONE, eruvs: [{ ...read, map: false }] }).notWatched).toEqual(['website', 'hotline', 'email alerts'])
    expect(placeCoverage(place, page, { ...NONE, eruvs: [{ ...read, map: false, site: true }], off: ['eruvs'] }).notWatched).toContain('hotline')
  })

  it('a link a watch opens is checked by that watch: an eruv’s status page as its website, a hospital’s Refuah link', () => {
    const eruvLinks = makeCategory({ id: 'eruv', kind: 'listing', hasPhone: false, detailFields: [{ key: 'status', label: 'Status', type: 'eruvStatus' }, { key: 'website', label: 'Website', type: 'url' }, { key: 'alerts', label: 'Email alerts', type: 'url' }] } as Partial<CategoryConfig>)
    const place = { id: 'e', website: 'https://eruv.org/', alerts: 'https://eruv.org/signup' }
    const opened = [{ resourceId: 'e', key: 'website' }]
    const links = [{ resourceId: 'e', field: 'Email alerts', key: 'alerts' }]
    expect(placeCoverage(place, eruvLinks, { ...NONE, links, linksOpened: opened, eruvs: [{ ...read, map: false }] }).notWatched).toEqual([])
    // Without the watch opening it, the website is not checked.
    expect(placeCoverage(place, eruvLinks, { ...NONE, links, eruvs: [{ ...read, map: false }] }).notWatched).toEqual(['website'])

    const hospitalPage = makeCategory({ id: 'h', kind: 'listing', hasPhone: false, detailFields: [{ key: 'r', label: 'Refuah Link', type: 'url' }] } as Partial<CategoryConfig>)
    const h = { id: 'h1', r: 'https://refuah.com/hospitals/x?q=y' }
    const refuah = [{ id: 'h1', watch: { active: true }, notOnRefuah: false }]
    expect(placeCoverage(h, hospitalPage, { ...NONE, hospitals: refuah, linksOpened: [{ resourceId: 'h1', key: 'r' }] }).notWatched).toEqual([])
    expect(placeCoverage(h, hospitalPage, { ...NONE, hospitals: refuah }).notWatched).toEqual(['refuah link'])
  })

  it('a link field is the Sunday check’s; a field no watch reads never counts', () => {
    const page = makeCategory({ id: 'p', kind: 'listing', hasPhone: false, detailFields: [{ key: 'cert', label: 'Kosher certification URL', type: 'url' }, { key: 'rav', label: 'Rav', type: 'text' }] } as Partial<CategoryConfig>)
    const place = { id: 'a', cert: 'https://k.org/a', rav: 'Rabbi A' }
    expect(placeCoverage(place, page, NONE).notWatched).toEqual(['kosher certification url'])
    expect(placeCoverage(place, page, { ...NONE, links: [{ resourceId: 'a', field: 'Kosher certification URL', key: 'cert' }] }).notWatched).toEqual([])
  })
})
