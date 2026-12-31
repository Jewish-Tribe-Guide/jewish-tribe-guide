import { afterEach, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const { mikvahOrgNear } = await import('./cityNets')
vi.stubEnv('GOOGLE_MAPS_SERVER_KEY', 'test')
afterEach(() => vi.unstubAllGlobals())

// On live, mikvah.org answered the plain request 403 and Memphis was given
// no mikvahs (Dec 31). A page that turns the reader away is opened as a
// browser opens it, as every other page is.
it('a directory that turns a plain request away is opened as any page is', async () => {
  const url = 'https://mikvah.org/mikvaos/250/tn/memphis/memphis-mikvah'
  const cards = `<a href="/mikvaos/250/tn/memphis/memphis-mikvah" class="dir-card" data-mikvah-id="250"><span class="dir-card__top"><span class="dir-card__name">Memphis Mikvah</span></span><span class="dir-card__addr">400 S. Yates Road</span></a>`
  vi.stubGlobal(
    'fetch',
    vi.fn(async (u: string | URL) =>
      String(u).includes('mikvah.org') ? new Response('no', { status: 403 }) : new Response(JSON.stringify({ status: 'OK', results: [{ geometry: { location: { lat: 35.12, lng: -89.87 } } }] }), { status: 200 }),
    ),
  )
  const opened: string[] = []
  const open = async (u: string) => (opened.push(u), { url: u, body: u === url ? '<p>nothing said</p>' : cards })
  const got = await mikvahOrgNear({ lat: 35.15, lng: -90.05, state: 'TN', stateName: 'Tennessee' } as never, open)
  expect(got.map((x) => x.name)).toEqual(['Memphis Mikvah'])
  expect(opened).toEqual(['https://mikvah.org/directory/united_states', url])
})
