import { describe, expect, it } from 'vitest'
import { findOnWebsite, mapLinkOn, previewEruv, type SiteReach } from './eruvSiteRead'
import type { EruvLineFile } from './eruvLine'

const NOW = new Date('2026-11-27T15:00:00Z')
const LINE: EruvLineFile = { lines: [{ name: 'Main', points: [[40, -75], [40.01, -75], [40.01, -74.99]] }] }

/** A made-up eruv's website: its pages by address. */
function site(pages: Record<string, string>, statusOf: Record<string, 'up' | 'down' | 'unknown'> = {}): SiteReach {
  return {
    fetchHome: async (url) => (url in pages ? { url, body: pages[url] } : { error: 'it didn’t answer' }),
    readPage: async (url) => {
      const s = statusOf[url]
      return s ? { ok: true, status: s, words: s === 'unknown' ? null : `The eruv is ${s}`, postedOn: null, at: NOW.toISOString() } : { ok: false, error: 'not a status page', at: NOW.toISOString() }
    },
    readMap: async (url) => (/mid=|\.kml/.test(url) ? { ok: true, file: LINE } : { ok: false, error: 'The map answered 404' }),
  }
}

const HOME = 'https://riverdaleeruv.org/'

describe('mapLinkOn', () => {
  it('finds a My Maps link in an iframe, unescaping &amp;', () => {
    expect(mapLinkOn('<iframe src="https://www.google.com/maps/d/embed?ehbc=2E312F&amp;mid=1AbC-d_9"></iframe>')).toBe('https://www.google.com/maps/d/embed?ehbc=2E312F&mid=1AbC-d_9')
  })
  it('takes a My Maps link before a map file', () => {
    expect(mapLinkOn('<a href="https://x.org/eruv.kml">file</a> <a href="https://www.google.com/maps/d/viewer?mid=Z1">map</a>')).toBe('https://www.google.com/maps/d/viewer?mid=Z1')
  })
  it('finds a KML file', () => {
    expect(mapLinkOn('<a href="https://x.org/files/eruv.kml">file</a>')).toBe('https://x.org/files/eruv.kml')
  })
  it('is null with no map, and for a plain Google Maps place link', () => {
    expect(mapLinkOn('<a href="https://www.google.com/maps/place/Riverdale">directions</a>')).toBeNull()
  })
})

describe('findOnWebsite', () => {
  it('finds the status page, a map on a page of its own, the phone and the alerts link', async () => {
    const reach = site(
      {
        [HOME]: `<a href="/status">Eruv status</a> <a href="/map">Eruv map</a> Hotline: 718-555-0143 <a href="https://groups.google.com/g/riverdale-eruv">Get alerts</a>`,
        'https://riverdaleeruv.org/map': '<iframe src="https://www.google.com/maps/d/embed?mid=RIV1"></iframe>',
      },
      { 'https://riverdaleeruv.org/status': 'up' },
    )
    expect(await findOnWebsite(HOME, reach, NOW)).toEqual({
      status: 'https://riverdaleeruv.org/status',
      map: 'https://www.google.com/maps/d/embed?mid=RIV1',
      phone: '(718) 555-0143',
      alerts: 'https://groups.google.com/g/riverdale-eruv',
    })
  })

  it('keeps no status page that says neither up nor down, and no phone when it gives two', async () => {
    const reach = site({ [HOME]: `<a href="/status">Status</a> Call 718-555-0143 or 718-555-0199` }, { 'https://riverdaleeruv.org/status': 'unknown' })
    expect(await findOnWebsite(HOME, reach, NOW)).toEqual({ status: null, map: null, phone: null, alerts: null })
  })

  it('says why when the website won’t open', async () => {
    expect(await findOnWebsite('https://gone.example/', site({}), NOW)).toEqual({ error: 'it didn’t answer' })
  })
})

describe('previewEruv', () => {
  it('reads the links given, and doesn’t open the website when nothing is looked for', async () => {
    let opened = 0
    const reach = site({}, { 'https://e.org/status': 'down' })
    const counted: SiteReach = { ...reach, fetchHome: async (u) => (opened++, reach.fetchHome!(u)) }
    const p = await previewEruv({ status: 'https://e.org/status', maps: ['https://www.google.com/maps/d/viewer?mid=A', 'https://e.org/old.kml'], website: HOME }, counted, NOW)
    expect(opened).toBe(0)
    expect(p.status).toEqual({ url: 'https://e.org/status', status: 'down', words: 'The eruv is down' })
    expect(p.maps.map((m) => 'file' in m)).toEqual([true, true])
    expect(p.site).toBeNull()
  })

  it('looks on the website for what wasn’t given, and reads what it finds', async () => {
    const reach = site({ [HOME]: '<a href="/status">Status</a> <iframe src="https://www.google.com/maps/d/embed?mid=RIV1"></iframe>' }, { 'https://riverdaleeruv.org/status': 'up' })
    const p = await previewEruv({ website: HOME, find: ['status', 'map'] }, reach, NOW)
    expect(p.status).toMatchObject({ url: 'https://riverdaleeruv.org/status', status: 'up' })
    expect(p.maps).toEqual([{ url: 'https://www.google.com/maps/d/embed?mid=RIV1', file: LINE }])
    expect(p.site).toEqual({ url: HOME, status: 'https://riverdaleeruv.org/status', map: 'https://www.google.com/maps/d/embed?mid=RIV1' })
  })

  it('says a link that wouldn’t read, and a website that wouldn’t open', async () => {
    const p = await previewEruv({ maps: ['https://e.org/nothing'], website: 'https://gone.example/', find: ['status'] }, site({}), NOW)
    expect(p.maps).toEqual([{ url: 'https://e.org/nothing', error: 'The map answered 404' }])
    expect(p.status).toBeNull()
    expect(p.site).toEqual({ url: 'https://gone.example/', error: 'it didn’t answer' })
  })
})
