import { describe, it, expect } from 'vitest'
import { readLineFile } from './eruvLines'
import { findOnWebsite } from './eruvSiteRead'

// Two eruvs in cities never read whose maps weren't drawn (Dec 23).
// Made-up maps and sites in those shapes.
const at = (body: string, url: string) => Object.defineProperty(new Response(body), 'url', { value: url })
const KML = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Eruv boundary</name><LineString><coordinates>-84.1,33.9,0 -84.2,33.9,0 -84.2,34.0,0</coordinates></LineString></Placemark></Document></kml>`

describe('an eruv map in a city never read', () => {
  it('follows a My Maps map with an old kind of id to the id it has now', async () => {
    const asked: string[] = []
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input)
      asked.push(url)
      if (url.includes('/maps/d/embed?mid=zOldKind.abc123')) return at('<html></html>', 'https://www.google.com/maps/d/embed?mid=1NewKindOfId_abc-DEF')
      if (url.includes('/maps/d/kml?mid=1NewKindOfId_abc-DEF')) return new Response(KML)
      return new Response('not found', { status: 404 })
    }) as typeof fetch
    const got = await readLineFile('https://www.google.com/maps/d/u/0/embed?mid=zOldKind.abc123', fetchImpl)
    expect(got.ok && got.file.lines.map((l) => l.name)).toEqual(['Eruv boundary'])
    expect(asked.some((u) => u.includes('kml?mid=1NewKindOfId_abc-DEF'))).toBe(true)
  })

  it('a map that is simply gone still says so', async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => (String(input).includes('/embed') ? at('', String(input)) : new Response('', { status: 404 }))) as typeof fetch
    expect(await readLineFile('https://www.google.com/maps/d/embed?mid=1GoneMap_abcdefghij', fetchImpl)).toEqual({ ok: false, error: 'The map answered 404' })
  })

  it('draws a site that turns a plain request away, and finds its map', async () => {
    const page = '<html><body><iframe src="https://www.google.com/maps/d/embed?mid=1MadeUpMap_abcdefghij&amp;ehbc=2E312F"></iframe></body></html>'
    const reach = { fetchHome: async () => ({ error: 'it turned the reader away (406)' }), readPage: async () => ({ ok: false as const, error: 'none', at: '' }) }
    expect(await findOnWebsite('https://shul.example/eruv', reach)).toEqual({ error: 'it turned the reader away (406)' })
    const found = await findOnWebsite('https://shul.example/eruv', { ...reach, render: async (url) => ({ url, body: page }) })
    expect('map' in found && found.map).toBe('https://www.google.com/maps/d/embed?mid=1MadeUpMap_abcdefghij&ehbc=2E312F')
  })
})
