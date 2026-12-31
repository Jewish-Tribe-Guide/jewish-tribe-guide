// Design step 4's first measure (Dec 30): the shul finder, on a city nobody
// has tuned for, from its name alone (docs/design.md, "Order to build in").
// A measure, not the finder: nothing here is part of the site.
//
//   npx tsx scripts/trial/shulFinder.mts <trial-name> "<City, State>" <timezone> [model] [--key=providence]
//
// With --key, each net is marked against exam/finding/<key>.json: the
// city's own published list of its shuls, written down before the finder
// was run on it (Dec 31). Every net is a lead there, not only the search:
// Portland (Dec 30) had the search as the weakest net.
//
// The design's three parts for shuls, each with what already exists:
// 1. Leads: a web search for the city's shuls. Asked the way the site
//    already searches the web (the same service as src/lib/webFind.ts),
//    twice, so the two answers can be set beside each other.
// 2. A second opinion: Google's place for each lead (choosePlace, as a
//    list's line is matched), or a directory that speaks for its members
//    (the OU's, Young Israel's, Chabad's, as shulSources.mts read them).
//    Beside them, as nets of their own to compare: Google's "synagogue"
//    places around the city, and OpenStreetMap's Jewish places of worship
//    (the standard open map; not measured before this).
// 3. The gate, the shul's own site giving davening times: not here. This
//    writes shuls.json (a lead with a second opinion and a website), and
//    fresh.mts reads each one's times with the site's own finder and reader.
//
// Only a place's name, address, website and movement are kept, never a
// person's details. Reads the web only; anything aimed at a database is
// refused.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const googleKey = process.env.GOOGLE_MAPS_SERVER_KEY
const apiKey = process.env.OPENAI_API_KEY
const keyName = process.argv.find((a) => a.startsWith('--key='))?.split('=')[1]
const [name, city, timezone, model] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
if (!name || !city || !timezone || !googleKey || !apiKey) {
  console.error('Usage: npx tsx scripts/trial/shulFinder.mts <trial-name> "<City, State>" <timezone>; needs GOOGLE_MAPS_SERVER_KEY and OPENAI_API_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { choosePlace, sharesName, streetNumber } = await import('../../src/lib/placeMatch')
const { samePlace, hostOf } = await import('../../src/lib/placeIdentity')
const { joinFound } = await import('../../src/lib/joinFound')
type GooglePlace = import('../../src/lib/placeMatch').GooglePlace
type Accept = import('../../src/lib/placeMatch').Accept
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')

type Shul = { source: string; name: string; address: string; lat: number | null; lng: number | null; website?: string; note?: string; /** Google's identity for it, when Google has it. */ placeId?: string }

const MILES = 25
/** The site's own model for a web search (webFind.ts), unless another is tried. */
const MODEL = model ?? 'gpt-4.1-mini'
const miles = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
const failed: string[] = []
let googleCalls = 0
let searchCalls = 0

type GoogleResult = { place_id: string; name?: string; vicinity?: string; formatted_address?: string; business_status?: string; types?: string[]; geometry?: { location?: { lat: number; lng: number } } }
const points = new Map<string, { lat: number; lng: number }>()
async function textSearch(q: string, at?: { lat: number; lng: number }): Promise<GoogleResult[]> {
  googleCalls++
  const bias = at ? `&location=${at.lat},${at.lng}&radius=30000` : ''
  const d = (await (await fetch(`https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(q)}${bias}&key=${googleKey}`, { signal: AbortSignal.timeout(15_000) })).json()) as { results?: GoogleResult[] }
  for (const c of d.results ?? []) if (c.geometry?.location) points.set(c.place_id, c.geometry.location)
  return d.results ?? []
}

// ── The city, from its name alone ──────────────────────────────────────────
const [place] = await textSearch(city)
const at = place?.geometry?.location
if (!at) {
  console.error(`Google has no place for “${city}”.`)
  process.exit(1)
}
const centre: { lat: number; lng: number } = at
const state = /,\s*([A-Z]{2})(?:\s+\d{5})?,\s*USA$/.exec(place.formatted_address ?? '')?.[1] ?? ''
console.log(`${city}: ${place.formatted_address} (${centre.lat}, ${centre.lng}), state ${state || 'not read'}`)
const near = (s: Shul) => s.lat !== null && s.lng !== null && miles(s.lat, s.lng, centre.lat, centre.lng) <= MILES

// ── 1. Leads: a web search, as the site searches ───────────────────────────
type Lead = { name: string; address: string; website: string }
async function webLeads(): Promise<Lead[]> {
  searchCalls++
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(300_000),
    body: JSON.stringify({
      model: MODEL,
      tools: [{ type: 'web_search' }],
      tool_choice: 'required',
      input: `Find every synagogue, shul, minyan and Chabad house that holds Jewish prayer services in ${city} and within about ${MILES} miles of it, of every movement, as a careful person would: search the web several ways (by movement, by neighbourhood and suburb, for community directories) and open the pages. Reply with only a JSON array, one object for each: {"name": its name, "address": its street address or "" if you did not see one, "website": its own website or ""}. Only places you saw on a page in this search. No other words.`,
    }),
  })
  if (!res.ok) throw new Error(`the search answered ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const body = (await res.json()) as { output?: { type: string; content?: { text?: string }[] }[] }
  const text = (body.output ?? []).filter((o) => o.type === 'message').flatMap((o) => o.content ?? []).map((c) => c.text ?? '').join('\n')
  const json = /\[[\s\S]*\]/.exec(text)?.[0]
  if (!json) throw new Error(`the search gave no list: ${text.slice(0, 200)}`)
  return (JSON.parse(json) as Partial<Lead>[]).filter((l) => l.name).map((l) => ({ name: String(l.name), address: String(l.address ?? ''), website: String(l.website ?? '') }))
}

/** A shul: Google calls it a synagogue or a place of worship. */
const shulPlace: Accept = (_l, g) => (g.types.some((t) => t === 'synagogue' || t === 'place_of_worship') ? null : `Google calls it ${g.types.filter((t) => !/^(point_of_interest|establishment)$/.test(t)).slice(0, 2).join(', ') || 'a business'}, not a place of worship`)

/** A lead put on the map: Google's place for it, when Google has one of
 *  that name there that it calls a place of worship. */
const placed = new Map<string, { g: GooglePlace | null; how: string }>()
async function onGoogle(l: Lead): Promise<{ g: GooglePlace | null; how: string }> {
  const key = `${l.name.toLowerCase()}|${l.address.toLowerCase()}`
  const had = placed.get(key)
  if (had) return had
  const found = (await textSearch(`${l.name}, ${l.address || city}`, centre).catch(() => [])).map((c) => ({ placeId: c.place_id, name: c.name ?? '', address: c.formatted_address ?? '', status: c.business_status ?? '', types: c.types ?? [] }))
  const inArea = (address: string) => !state || new RegExp(`\\b${state}\\b`).test(address)
  const c = choosePlace({ name: l.name, address: streetNumber(l.address) ? l.address : '' }, found, { inArea, areaKnown: true, areaLabel: state || 'that area', accept: shulPlace })
  const got = { g: c.place && c.place.status !== 'CLOSED_PERMANENTLY' ? c.place : null, how: c.place?.status === 'CLOSED_PERMANENTLY' ? 'Google says it has closed for good' : c.how }
  placed.set(key, got)
  return got
}
async function websiteOf(id: string): Promise<string> {
  googleCalls++
  return ((await (await fetch(`https://maps.googleapis.com/maps/api/place/details/json?place_id=${id}&fields=website&key=${googleKey}`)).json()) as { result?: { website?: string } }).result?.website ?? ''
}

// ── 2. The other nets ──────────────────────────────────────────────────────
async function google(): Promise<Shul[]> {
  // The centre and four points about eleven miles out, each asked for
  // twelve miles around: Google gives sixty places a point at most.
  const off = 0.16
  const centres = [centre, { lat: centre.lat + off, lng: centre.lng }, { lat: centre.lat - off, lng: centre.lng }, { lat: centre.lat, lng: centre.lng + off * 1.4 }, { lat: centre.lat, lng: centre.lng - off * 1.4 }]
  const seen = new Map<string, Shul>()
  for (const c of centres) {
    let token = ''
    for (let page = 0; page < 3; page++) {
      googleCalls++
      const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${c.lat},${c.lng}&radius=20000&type=synagogue&key=${googleKey}${token ? `&pagetoken=${token}` : ''}`
      const d = (await (await fetch(url, { signal: AbortSignal.timeout(20_000) })).json()) as { next_page_token?: string; results?: GoogleResult[] }
      for (const r of d.results ?? []) {
        if (r.business_status === 'CLOSED_PERMANENTLY') continue
        seen.set(r.place_id, { source: 'Google', name: r.name ?? '', address: r.vicinity ?? '', lat: r.geometry?.location?.lat ?? null, lng: r.geometry?.location?.lng ?? null, placeId: r.place_id })
      }
      if (!d.next_page_token) break
      token = d.next_page_token
      await pause(2200)
    }
  }
  return [...seen.values()]
}
async function ou(): Promise<Shul[]> {
  if (!state) throw new Error('no state to ask for')
  const url = `https://schools-api.ouapis.org/public/community-resource?page=1&limit=500&order=id&direction=asc&name=&state=${state}&city=&type=&zip=0`
  const d = (await (await fetch(url, { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(30_000) })).json()) as { results?: Record<string, unknown>[] }
  return (d.results ?? []).flatMap((r) => {
    if (r.type !== 'synagogue' || r.is_active === false) return []
    const a = (r.address ?? {}) as Record<string, string>
    return [{ source: 'OU', name: String(r.name ?? ''), address: [a.Street, a.City, [a.State, a.Zip].filter(Boolean).join(' ')].filter(Boolean).join(', '), lat: Number(r.latitude) || null, lng: Number(r.longitude) || null, website: String(r.website ?? '') || undefined, note: r.movement ? `movement: ${r.movement}` : undefined }]
  })
}
async function youngIsrael(): Promise<Shul[]> {
  const url = `https://youngisrael.org/wp-admin/admin-ajax.php?action=store_search&lat=${centre.lat}&lng=${centre.lng}&max_results=100&search_radius=50&autoload=0`
  const d = (await (await fetch(url, { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(30_000) })).json()) as Record<string, string>[]
  // With no branch in reach it answers with something that isn't a list.
  if (!Array.isArray(d)) return []
  return d.map((r) => ({ source: 'Young Israel', name: r.store, address: [r.address, r.city, r.state].filter(Boolean).join(', '), lat: Number(r.lat) || null, lng: Number(r.lng) || null, website: r.url || undefined }))
}
/** The kinds of centre that hold services; a day camp isn't a shul. */
const CHABAD_KINDS = /^(chabad house|campus chabad house|synagogue|israeli center|russian jewry center)$/i
async function chabad(): Promise<Shul[]> {
  const d = (await (await fetch('https://www.chabad.org/api/v2/chabadorg/centers/', { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(60_000) })).json()) as { data?: Record<string, unknown>[] }
  return (d.data ?? []).flatMap((r) => {
    const kind = ((r['center-type'] ?? {}) as { name?: string }).name ?? ''
    const at = (r.coordinates ?? {}) as { latitude?: number; longitude?: number }
    if (!CHABAD_KINDS.test(kind) || !at.latitude || !at.longitude) return []
    return [{ source: 'Chabad', name: String(r.name ?? ''), address: String(r.city ?? ''), lat: at.latitude, lng: at.longitude, note: `${kind}; movement: Chabad` }]
  })
}
/** OpenStreetMap's Jewish places of worship, through its public query
 *  service: the standard open map of such places. */
async function openStreetMap(): Promise<Shul[]> {
  const q = `[out:json][timeout:60];nwr["amenity"="place_of_worship"]["religion"="jewish"](around:${Math.round(MILES * 1609.34)},${centre.lat},${centre.lng});out center tags;`
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'community-guide-trial' }, body: `data=${encodeURIComponent(q)}`, signal: AbortSignal.timeout(90_000) })
  if (!res.ok) throw new Error(`it answered ${res.status}`)
  const d = (await res.json()) as { elements?: { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] }
  return (d.elements ?? []).flatMap((e) => {
    const t = e.tags ?? {}
    if (!t.name) return []
    return [{ source: 'OpenStreetMap', name: t.name, address: [[t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', '), lat: e.lat ?? e.center?.lat ?? null, lng: e.lon ?? e.center?.lon ?? null, website: t.website ?? t['contact:website'], note: t.denomination ? `movement: ${t.denomination}` : undefined }]
  })
}

const all: Shul[] = []
const counts: Record<string, { read: number; near: number }> = {}
const leadRuns: Lead[][] = []
const leadLines: string[] = []
for (const run of ['Search 1', 'Search 2']) {
  try {
    const leads = await webLeads()
    leadRuns.push(leads)
    let on = 0
    for (const l of leads) {
      const { g, how } = await onGoogle(l)
      const at = g ? points.get(g.placeId) : undefined
      if (g) on++
      all.push({ source: run, name: g?.name ?? l.name, address: g?.address ?? l.address, lat: at?.lat ?? null, lng: at?.lng ?? null, website: l.website || undefined, placeId: g?.placeId, note: g ? undefined : `not on Google: ${how}` })
      leadLines.push(`${run}: ${l.name} (${l.address || 'no address'})${l.website ? ` · ${l.website}` : ''}\n   → Google: ${g ? `${g.name}, ${g.address}` : `— ${how}`}`)
    }
    counts[run] = { read: leads.length, near: on }
    console.log(`${run} (${MODEL}): ${leads.length} leads, ${on} with Google's place`)
  } catch (err) {
    failed.push(`${run}: ${err instanceof Error ? err.message : err}`)
    console.log(`${run} failed: ${err instanceof Error ? err.message : err}`)
  }
}
const nets: [string, () => Promise<Shul[]>][] = [['Google', google], ['OU', ou], ['Young Israel', youngIsrael], ['Chabad', chabad], ['OpenStreetMap', openStreetMap]]
for (const [label, read] of nets) {
  try {
    const got = await read()
    const here = got.filter(near)
    counts[label] = { read: got.length, near: here.length }
    all.push(...here)
    console.log(`${label}: ${got.length} read, ${here.length} within ${MILES} miles`)
  } catch (err) {
    failed.push(`${label}: ${err instanceof Error ? err.message : err}`)
    console.log(`${label} failed: ${err instanceof Error ? err.message : err}`)
  }
}

// ── One place across the nets ──────────────────────────────────────────────
// The site's one answer to "which place is this?" (placeIdentity.ts): two
// with Google's identity are the same or not by it. Beside it, for a
// directory's entry that is a map point and a name with no street: within
// about 150 yards and sharing a word of its own name.
const same = (a: Shul, b: Shul) => {
  if (a.placeId && b.placeId) return a.placeId === b.placeId
  const d = a.lat !== null && a.lng !== null && b.lat !== null && b.lng !== null ? miles(a.lat, a.lng, b.lat, b.lng) : null
  // Miles apart on the map is two places, whatever they're called: the open
  // map's "Temple Beth-El" of Providence, which has no address there, was
  // taken for Fall River's (Dec 31).
  if (d !== null && d > 1) return false
  if (samePlace({ name: a.name, address: a.address, website: a.website }, { name: b.name, address: b.address, website: b.website })) return true
  return d !== null && d <= 0.09 && sharesName(a.name, b.name)
}
// (joinFound.ts does the joining; `same` marks a run against a city's list.)
//
// A search's lead that Google hasn't got gives a street and no point, and
// Chabad's directory a point and no street: with nothing in common, one
// shul was two, and neither had a second opinion (Barrington, Dec 31). So
// the street is asked for its point.
await Promise.all(
  all.filter((s) => s.lat === null && streetNumber(s.address)).map(async (s) => {
    const loc = (await textSearch(s.address, centre).catch(() => []))[0]?.geometry?.location
    if (loc) Object.assign(s, loc)
  }),
)
const places = joinFound(all)
const has = (p: Shul[], src: string) => p.some((s) => s.source === src)
const isLead = (p: Shul[]) => has(p, 'Search 1') || has(p, 'Search 2')
/** A second opinion: Google's place for it, or a directory that speaks for its members. */
const SECOND = ['Google', 'OU', 'Young Israel', 'Chabad']
const second = (p: Shul[]) => SECOND.some((l) => has(p, l)) || p.some((s) => s.placeId)
const labels = ['Search 1', 'Search 2', ...nets.map(([l]) => l)]
const line = (p: Shul[]) => {
  const first = p.find((s) => s.source === 'Google') ?? p.find((s) => s.placeId) ?? p[0]
  const sites = [...new Set(p.map((s) => s.website).filter(Boolean))]
  return `${first.name} (${first.address || 'no address'}) · in: ${labels.filter((l) => has(p, l)).join(', ')}${sites.length ? ` · ${sites[0]}` : ''}`
}

// ── What goes on to the gate: with a second opinion, and a website ─────────
// Google's place for it or a directory's word; and with no key, a search's
// lead too, as the design first had it. With a key, any net's.
/** Two names that begin with the same three words. */
const oneName = (a: string, b: string) => {
  const [x, y] = [a, b].map((n) => (n.toLowerCase().match(/[a-z0-9]+/g) ?? []).slice(0, 3).join(' '))
  return x === y
}
const shuls: { shul: string; website: string; timezone: string }[] = []
const noSite: string[] = []
const siteOf = new Map<Shul[], string>()
await Promise.all(
  places.filter((q) => (keyName || isLead(q)) && second(q)).map(async (p) => {
    const id = p.map((s) => s.placeId).find(Boolean)
    const site = (id ? await websiteOf(id).catch(() => '') : '') || p.map((s) => s.website).find(Boolean) || ''
    if (site) siteOf.set(p, site)
  }),
)
for (const p of places.filter((q) => (keyName || isLead(q)) && second(q))) {
  const site = siteOf.get(p)
  const first = p.find((s) => s.placeId) ?? p[0]
  // One shul in two buildings (Temple Emanu-El's sanctuary and its chapel,
  // each a place of Google's own): one website and one name is one draft.
  // The three Chabads on chabadri.org have names of their own, and stay.
  const twin = site ? shuls.find((x) => hostOf(x.website) === hostOf(site) && oneName(x.shul, first.name)) : undefined
  if (twin) { console.log(`one shul, two buildings: ${twin.shul} and ${first.name}`); continue }
  if (site) shuls.push({ shul: first.name, website: site, timezone })
  else noSite.push(line(p))
}

// ── Marked against the city's own list ─────────────────────────────────────
type KeyShul = { name: string; address: string; website?: string }
const marks: string[] = []
let marked: Record<string, unknown> | undefined
if (keyName) {
  const key = JSON.parse(readFileSync(`exam/finding/${keyName}.json`, 'utf8')) as { shuls: KeyShul[] }
  const hits = new Map<KeyShul, Shul[][]>()
  const counted: KeyShul[] = []
  for (const k of key.shuls) {
    // Where the list says it is, for the distance and for a directory's
    // bare map point.
    const loc = k.address ? (await textSearch(k.address, centre))[0]?.geometry?.location : undefined
    if (loc && miles(loc.lat, loc.lng, centre.lat, centre.lng) > MILES) {
      marks.push(`beyond ${MILES} miles, not counted: ${k.name} (${k.address})`)
      continue
    }
    counted.push(k)
    const me: Shul = { source: 'key', name: k.name, address: k.address, lat: loc?.lat ?? null, lng: loc?.lng ?? null, website: k.website ? `https://${k.website}` : undefined }
    hits.set(k, places.filter((p) => p.some((q) => same(q, me)) || (siteOf.has(p) && !!me.website && samePlace({ name: p[0].name, address: '', website: siteOf.get(p) }, { name: me.name, address: '', website: me.website }))))
  }
  const by = (f: (p: Shul[]) => boolean) => counted.filter((k) => hits.get(k)!.some(f)).length
  const dirs = (p: Shul[]) => ['OU', 'Young Israel', 'Chabad'].some((l) => has(p, l))
  marked = {
    onTheKey: counted.length,
    'Search 1': by((p) => has(p, 'Search 1')),
    'Search 2': by((p) => has(p, 'Search 2')),
    ...Object.fromEntries(nets.map(([l]) => [l, by((p) => has(p, l))])),
    'Google or a directory': by((p) => has(p, 'Google') || dirs(p)),
    'and the open map': by((p) => has(p, 'Google') || dirs(p) || has(p, 'OpenStreetMap')),
    'every net': by(() => true),
    'to the gate (a second opinion and a website)': by((p) => siteOf.has(p)),
  }
  for (const k of counted) marks.push(`${hits.get(k)!.length ? 'found' : 'MISSED'}: ${k.name} (${k.address || k.website})${hits.get(k)!.map((p) => `\n     ${line(p)}`).join('')}`)
  const onKey = new Set([...hits.values()].flat())
  for (const p of places) if (!onKey.has(p)) marks.push(`not on the key: ${line(p)}${siteOf.has(p) ? ` · ${siteOf.get(p)}` : ''}`)
}

const root = path.resolve('trials', name)
mkdirSync(root, { recursive: true })
const groups = {
  'A lead with a second opinion': places.filter((p) => isLead(p) && second(p)).map(line),
  'A lead only (it waits unseen)': places.filter((p) => isLead(p) && !second(p)).map(line),
  'No search found it; two or more other nets have it': places.filter((p) => !isLead(p) && new Set(p.map((s) => s.source)).size >= 2).map(line),
  ...Object.fromEntries(nets.map(([l]) => [`No search found it; only ${l} has it`, places.filter((p) => !isLead(p) && new Set(p.map((s) => s.source)).size === 1 && has(p, l)).map(line)])),
}
const both = places.filter((p) => has(p, 'Search 1') && has(p, 'Search 2')).length
const summary = {
  city: `${city}: ${place.formatted_address}`,
  within: `${MILES} miles`,
  model: MODEL,
  nets: counts,
  places: places.length,
  leads: { places: places.filter(isLead).length, inBothSearches: both, withSecondOpinion: places.filter((p) => isLead(p) && second(p)).length, leadOnly: places.filter((p) => isLead(p) && !second(p)).length },
  ...(marked ? { marked } : {}),
  toTheGate: { withWebsite: shuls.length, noWebsite: noSite.length },
  noSearchFound: Object.fromEntries(Object.entries(groups).slice(2).map(([k, v]) => [k, v.length])),
  failed,
  googleCalls,
  searchCalls,
}
writeFileSync(path.join(root, 'places.json'), JSON.stringify(places, null, 1))
writeFileSync(path.join(root, 'leads.json'), JSON.stringify({ runs: leadRuns, lines: leadLines }, null, 1))
writeFileSync(path.join(root, 'groups.json'), JSON.stringify({ ...groups, 'On to the gate, no website': noSite }, null, 1))
writeFileSync(path.join(root, 'shuls.json'), JSON.stringify(shuls, null, 1))
writeFileSync(path.join(root, 'summary.json'), JSON.stringify(summary, null, 1))
if (keyName) writeFileSync(path.join(root, 'marks.txt'), marks.join('\n'))
console.log(JSON.stringify(summary, null, 1))
process.exit(0)
