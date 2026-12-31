import { joinFound, milesBetween, type FoundRecord } from './joinFound'
import { MIKVAH_ORG, mikvahOrgCards, parseMikvahOrgPage } from './mikvahOrg'
import { hostOf } from './placeIdentity'
import { WATCH_FETCH_HEADERS } from './websiteWatch'

// ── Where a new city's places are looked for (docs/design.md, step 4) ──────
// Google's "synagogue" places and the directories that speak for their
// members (the OU's, Young Israel's, Chabad's) for shuls; mikvah.org for
// mikvahs; Google for the certifiers around it. Leads only: nothing here
// says a place is one. Moved from the trial (scripts/trial/shulFinder.mts,
// measured on Portland, Austin, Omaha and Providence, Dec 30-31), which now
// asks these. From a directory only a place's name, address, website and
// movement are kept, never a person's details. Server-only.

/** How far out a city's places are looked for. */
export const CITY_MILES = 25

export type City = { lat: number; lng: number; /** "RI" */ state: string; /** "Rhode Island" */ stateName: string }

export type NetRecord = FoundRecord & { source: 'Google' | 'OU' | 'Young Israel' | 'Chabad'; note?: string }

/** One place several nets may have found. `vouched`: a directory that
 *  speaks for its members has it. */
export type ShulLead = { name: string; address: string; website: string; placeId?: string; vouched?: string }

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
const within = (c: City, s: Pick<FoundRecord, 'lat' | 'lng'>) => (milesBetween(c, s) ?? Infinity) <= CITY_MILES

type GoogleResult = { place_id: string; name?: string; vicinity?: string; formatted_address?: string; business_status?: string; geometry?: { location?: { lat: number; lng: number } } }

async function google<T>(what: string, query: string): Promise<T> {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY
  if (!key) throw new Error('Google isn’t set up here')
  const res = await fetch(`https://maps.googleapis.com/maps/api/${what}/json?${query}&key=${key}`, { signal: AbortSignal.timeout(20_000) })
  const body = (await res.json()) as T & { status?: string }
  // An answer of nothing is an answer; a refusal is not, and read as one
  // it would say a city has no shuls.
  if (body.status && body.status !== 'OK' && body.status !== 'ZERO_RESULTS') throw new Error(`Google answered ${body.status}`)
  return body
}

type Geocoded = { results?: { geometry?: { location?: { lat: number; lng: number } }; address_components?: { types: string[]; long_name: string; short_name: string }[] }[] }

/** The state a city's centre is in, for the directories asked by state. */
export async function cityAt(at: { lat: number; lng: number }): Promise<City> {
  const d = await google<Geocoded>('geocode', `latlng=${at.lat},${at.lng}&result_type=administrative_area_level_1`)
  const state = d.results?.flatMap((r) => r.address_components ?? []).find((c) => c.types.includes('administrative_area_level_1'))
  return { ...at, state: state?.short_name ?? '', stateName: state?.long_name ?? '' }
}

/** Where an address is, or null. */
export async function pointOf(address: string): Promise<{ lat: number; lng: number } | null> {
  const d = await google<Geocoded>('geocode', `address=${encodeURIComponent(address)}`)
  return d.results?.[0]?.geometry?.location ?? null
}

/** Whether an address is in the city's reach. Null: it can't be placed. */
export async function inReach(city: City, address: string): Promise<boolean | null> {
  const at = await pointOf(address)
  return at ? within(city, at) : null
}

export async function googleShuls(c: City): Promise<NetRecord[]> {
  // The centre and four points about eleven miles out, each asked for
  // twelve miles around: Google gives sixty places a point at most.
  const off = 0.16
  const centres = [c, { lat: c.lat + off, lng: c.lng }, { lat: c.lat - off, lng: c.lng }, { lat: c.lat, lng: c.lng + off * 1.4 }, { lat: c.lat, lng: c.lng - off * 1.4 }]
  const seen = new Map<string, NetRecord>()
  await Promise.all(
    centres.map(async (at) => {
      let token = ''
      for (let page = 0; page < 3; page++) {
        const d = await google<{ next_page_token?: string; results?: GoogleResult[] }>('place/nearbysearch', `location=${at.lat},${at.lng}&radius=20000&type=synagogue${token ? `&pagetoken=${token}` : ''}`)
        for (const r of d.results ?? []) {
          if (r.business_status === 'CLOSED_PERMANENTLY') continue
          seen.set(r.place_id, { source: 'Google', name: r.name ?? '', address: r.vicinity ?? '', lat: r.geometry?.location?.lat ?? null, lng: r.geometry?.location?.lng ?? null, placeId: r.place_id })
        }
        if (!d.next_page_token) break
        token = d.next_page_token
        // Google's next page isn't ready until a moment after it's named.
        await pause(2200)
      }
    }),
  )
  return [...seen.values()]
}

const read = async (url: string, ms = 30_000) => {
  const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(ms) })
  if (!res.ok) throw new Error(`it answered ${res.status}`)
  return res
}

export async function ouShuls(c: City): Promise<NetRecord[]> {
  if (!c.state) return []
  const url = `https://schools-api.ouapis.org/public/community-resource?page=1&limit=500&order=id&direction=asc&name=&state=${encodeURIComponent(c.state)}&city=&type=&zip=0`
  const d = (await (await read(url)).json()) as { results?: Record<string, unknown>[] }
  return (d.results ?? []).flatMap((r): NetRecord[] => {
    if (r.type !== 'synagogue' || r.is_active === false) return []
    const a = (r.address ?? {}) as Record<string, string>
    return [{ source: 'OU', name: String(r.name ?? ''), address: [a.Street, a.City, [a.State, a.Zip].filter(Boolean).join(' ')].filter(Boolean).join(', '), lat: Number(r.latitude) || null, lng: Number(r.longitude) || null, website: String(r.website ?? '') || undefined, note: r.movement ? `movement: ${r.movement}` : undefined }]
  })
}

export async function youngIsraelShuls(c: City): Promise<NetRecord[]> {
  const url = `https://youngisrael.org/wp-admin/admin-ajax.php?action=store_search&lat=${c.lat}&lng=${c.lng}&max_results=100&search_radius=50&autoload=0`
  const d = (await (await read(url)).json()) as Record<string, string>[]
  // With no branch in reach it answers with something that isn't a list.
  if (!Array.isArray(d)) return []
  return d.map((r) => ({ source: 'Young Israel', name: r.store, address: [r.address, r.city, r.state].filter(Boolean).join(', '), lat: Number(r.lat) || null, lng: Number(r.lng) || null, website: r.url || undefined }))
}

/** The kinds of centre that hold services; a day camp isn't a shul. */
const CHABAD_KINDS = /^(chabad house|campus chabad house|synagogue|israeli center|russian jewry center)$/i
export async function chabadShuls(): Promise<NetRecord[]> {
  const d = (await (await read('https://www.chabad.org/api/v2/chabadorg/centers/', 60_000)).json()) as { data?: Record<string, unknown>[] }
  return (d.data ?? []).flatMap((r): NetRecord[] => {
    const kind = ((r['center-type'] ?? {}) as { name?: string }).name ?? ''
    const at = (r.coordinates ?? {}) as { latitude?: number; longitude?: number }
    if (!CHABAD_KINDS.test(kind) || !at.latitude || !at.longitude) return []
    return [{ source: 'Chabad', name: String(r.name ?? ''), address: String(r.city ?? ''), lat: at.latitude, lng: at.longitude, note: `${kind}; movement: Chabad` }]
  })
}

/** Two names that begin with the same three words. */
const oneName = (a: string, b: string) => {
  const [x, y] = [a, b].map((n) => (n.toLowerCase().match(/[a-z0-9]+/g) ?? []).slice(0, 3).join(' '))
  return x === y
}

/** The nets' records as shuls to read, and the names of those with no
 *  website that only Google has, which wait unseen. One a directory speaks
 *  for is drafted without a site, with a question (cityFinder.ts). `websiteOf`: Google's website for a place of its own. */
export async function shulLeads(records: readonly NetRecord[], websiteOf: (placeId: string) => Promise<string | null>): Promise<{ shuls: ShulLead[]; noSite: string[] }> {
  const places = joinFound(records)
  const sites = await Promise.all(
    places.map(async (p) => {
      const id = p.map((s) => s.placeId).find(Boolean)
      return (id ? await websiteOf(id).catch(() => null) : null) || p.map((s) => s.website).find(Boolean) || ''
    }),
  )
  const shuls: ShulLead[] = []
  const noSite: string[] = []
  places.forEach((p, i) => {
    const first = p.find((s) => s.placeId) ?? p[0]
    const website = sites[i]
    const vouched = p.find((s) => s.source !== 'Google')?.source
    if (!website && !vouched) return void noSite.push(first.name)
    // One shul in two buildings (Temple Emanu-El's sanctuary and its chapel,
    // each a place of Google's own): one website and one name is one draft.
    if (website && shuls.some((x) => x.website && hostOf(x.website) === hostOf(website) && oneName(x.name, first.name))) return
    shuls.push({ name: first.name, address: first.address, website: !website || /^https?:/i.test(website) ? website : `https://${website}`, ...(first.placeId ? { placeId: first.placeId } : {}), ...(vouched ? { vouched } : {}) })
  })
  return { shuls, noSite }
}

/** Every net asked. One that can't be read is named, and the rest stand:
 *  Google alone finds most of a city's shuls. */
export async function askShulNets(c: City): Promise<{ records: NetRecord[]; failed: string[] }> {
  const nets: [string, () => Promise<NetRecord[]>][] = [
    ['Google', () => googleShuls(c)],
    ['OU', () => ouShuls(c)],
    ['Young Israel', () => youngIsraelShuls(c)],
    ['Chabad', chabadShuls],
  ]
  const got = await Promise.allSettled(nets.map(([, ask]) => ask()))
  const records: NetRecord[] = []
  const failed: string[] = []
  got.forEach((g, i) => {
    if (g.status === 'fulfilled') records.push(...g.value.filter((s) => within(c, s)))
    else failed.push(`${nets[i][0]}: ${g.reason instanceof Error ? g.reason.message : g.reason}`)
  })
  return { records, failed }
}

/** The websites of the certifiers Google has around a city. */
export async function certifierSites(city: string, c: City, websiteOf: (placeId: string) => Promise<string | null>): Promise<{ name: string; website: string }[]> {
  const asked = await Promise.all(
    ['vaad hakashrus', 'kosher certification agency', 'kashrut council'].map((q) => google<{ results?: GoogleResult[] }>('place/textsearch', `query=${encodeURIComponent(`${q} in ${city}`)}&location=${c.lat},${c.lng}&radius=40000`)),
  )
  const near = new Map(asked.flatMap((a) => a.results ?? []).filter((g) => g.geometry?.location && within(c, g.geometry.location) && g.business_status !== 'CLOSED_PERMANENTLY').map((g) => [g.place_id, g.name ?? '']))
  const sites = await Promise.all([...near].map(async ([id, name]) => ({ name, website: (await websiteOf(id).catch(() => null)) ?? '' })))
  return sites.filter((s) => s.website)
}

export type MikvahLead = { name: string; address: string; website: string | null; /** Where it was found. */ url: string; lat?: number | null; lng?: number | null }

/** mikvah.org's mikvahs in reach. Its cards are asked for by the state in
 *  their address; each one's town is only in its link. */
export async function mikvahOrgNear(c: City, open: (url: string) => Promise<{ body: string } | null>): Promise<MikvahLead[]> {
  // Asked plainly; one that turns that away (it answered live's servers 403,
  // Dec 31) is opened as the reader opens any page.
  const pageOf = (url: string) =>
    read(url)
      .then((r) => r.text())
      .catch(async (err) => {
        const p = await open(url).catch(() => null)
        if (!p) throw err
        return p.body
      })
  const cards = mikvahOrgCards(await pageOf(`${MIKVAH_ORG}/directory/united_states`))
  const states = [c.stateName, c.state].filter(Boolean).map((s) => s.toLowerCase().replace(/ /g, '-'))
  const mine = cards.filter((k) => states.includes(k.url.split('/')[5]?.toLowerCase() ?? ''))
  const near = await Promise.all(
    mine.map(async (k) => {
      const [, , , , , st, town] = k.url.split('/')
      const at = await pointOf(`${k.address}, ${decodeURIComponent(town ?? '').replace(/-/g, ' ')}, ${st}`).catch(() => null)
      return at && within(c, at) ? { k, at } : null
    }),
  )
  const out: MikvahLead[] = []
  for (const n of near) {
    if (!n) continue
    const page = await pageOf(n.k.url).catch(() => null)
    const p = page ? parseMikvahOrgPage(page, n.k.url) : null
    out.push({ name: p?.name ?? n.k.name, address: p?.address ?? n.k.address, website: p?.website ?? null, url: n.k.url, ...n.at })
  }
  return out
}
