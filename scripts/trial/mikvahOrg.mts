// The mikvah.org trial (Dec 22): can mikvah.org be the list mikvahs are
// found from, as a hechsher agency's list is for food? The user, Dec 22:
// "should be a good source for finding mikvahs".
//
//   npx tsx scripts/trial/mikvahOrg.mts <trial-name>
//
// Three layers, as for food: the list finds a place, Google makes it a
// place, its own site fills the rest. This tries the first two:
// - its United States directory is read by code (src/lib/mikvahOrg.ts): a
//   card per mikvah;
// - a sample is opened, each mikvah's own page read by code: address,
//   phones, schedule, shul, supervision, website, access;
// - Google is asked for each by name and address, and a place taken only
//   when it is the mikvah itself at that address (chooseMikvah). A mikvah
//   in a shul's building, with no Google place of its own, is listed from
//   mikvah.org's address and says which building it is in.
// The sample: every mikvah in Pennsylvania and New Jersey (Philly's are
// set beside the guide's own), every one in Maryland (a second city,
// Baltimore), and a spread of the rest.
//
// Reads only: production through the read key, before any other request;
// after that, anything aimed at the database is refused. Then judge it:
// JUDGE_KIND=places npx tsx scripts/trial/judge.mts <trial>

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { readLiveWithReadKey } from '../liveReadKey.mjs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const googleKey = process.env.GOOGLE_MAPS_SERVER_KEY
const [name] = process.argv.slice(2)
if (!name || !googleKey) {
  console.error('Usage: npx tsx scripts/trial/mikvahOrg.mts <trial-name>; needs GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}

// The guide's own mikvahs, to say which of mikvah.org's we already have.
readLiveWithReadKey()
const live = createClient(process.env.PROD_SUPABASE_URL!, process.env.PROD_SUPABASE_READ_KEY!, { auth: { persistSession: false } })
const { data: rows, error } = await live.from('resource').select('name, address, details').eq('community_id', 'philly').eq('status', 'approved').ilike('category', '%mikv%')
if (error) throw error
const ours = (rows ?? []).map((r) => ({ name: r.name as string, address: (r.address as string) ?? '', placeId: ((r.details ?? {}) as Record<string, unknown>).placeId as string | undefined }))

const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { MIKVAH_ORG, mikvahOrgCards, parseMikvahOrgPage, chooseMikvah, mikvahNameWords } = await import('../../src/lib/mikvahOrg')
const { sameSpot, sameName, doorsOff } = await import('../../src/lib/placeMatch')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
type GooglePlace = import('../../src/lib/placeMatch').GooglePlace

const get = async (url: string) => {
  const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.text()
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

let calls = 0
async function search(input: string): Promise<GooglePlace[]> {
  calls++
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(input)}&key=${googleKey}`
  const data = (await (await fetch(url, { signal: AbortSignal.timeout(15_000) })).json()) as { status: string; error_message?: string; results?: { place_id: string; name?: string; formatted_address?: string; business_status?: string; types?: string[] }[] }
  if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') throw new Error(`${data.status} ${data.error_message ?? ''}`)
  return (data.results ?? [])
    .map((c) => ({ placeId: c.place_id, name: c.name ?? '', address: c.formatted_address ?? '', status: c.business_status ?? '', types: c.types ?? [] }))
    .filter((c) => !c.types.some((t) => /^(street_address|route|premise|subpremise)$/.test(t)) || c.types.includes('establishment'))
}

const STATES: Record<string, string> = { pennsylvania: 'PA', 'new jersey': 'NJ', maryland: 'MD', 'new york': 'NY', california: 'CA', florida: 'FL', illinois: 'IL', massachusetts: 'MA', ohio: 'OH', texas: 'TX', michigan: 'MI', connecticut: 'CT', georgia: 'GA', arizona: 'AZ', colorado: 'CO', washington: 'WA', virginia: 'VA', delaware: 'DE', missouri: 'MO', minnesota: 'MN', wisconsin: 'WI', tennessee: 'TN', nevada: 'NV', oregon: 'OR', indiana: 'IN', louisiana: 'LA', 'north carolina': 'NC', 'south carolina': 'SC', 'rhode island': 'RI' }
/** "Pennsylvania" or "PA" → PA. */
const state = (region: string) => STATES[region.trim().toLowerCase()] ?? (/^[A-Za-z]{2}$/.test(region.trim()) ? region.trim().toUpperCase() : null)
/** The state in a directory link: /mikvaos/1070/pennsylvania/… or /pa/…. */
const linkState = (url: string) => state(decodeURIComponent(url.split('/')[5] ?? '').replace(/-/g, ' '))

// Philly's centre and how far out its guide reaches, to say which of
// mikvah.org's the guide would want.
const PHILLY = { lat: 39.9526, lng: -75.1652 }
const PHILLY_MILES = 30
const miles = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}

const root = path.resolve('trials', name)
mkdirSync(path.join(root, 'items'), { recursive: true })

const cards = mikvahOrgCards(await get(`${MIKVAH_ORG}/directory/united_states`))
console.log(`${cards.length} mikvahs on the United States page`)
const by = (s: string) => cards.filter((c) => linkState(c.url) === s)
const rest = cards.filter((c) => !['PA', 'NJ', 'MD'].includes(linkState(c.url) ?? ''))
const spread = <T,>(xs: T[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.floor((i * xs.length) / n)]))
// GROUPS=TX,GA reads those states whole and nothing else: the set-aside
// mikvahs (Dec 22), from states no trial had read whole.
const only = process.env.GROUPS?.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean)
const groups: { id: string; title: string; cards: typeof cards }[] = only?.length ? only.map((st) => ({ id: st.toLowerCase(), title: st, cards: by(st) })) : [
  { id: 'pa', title: 'Pennsylvania', cards: by('PA') },
  { id: 'nj', title: 'New Jersey', cards: by('NJ') },
  { id: 'md', title: 'Maryland', cards: by('MD') },
  { id: 'elsewhere', title: `Elsewhere: a sample (25 of ${rest.length})`, cards: spread(rest, 25) },
]

const summary: Record<string, unknown>[] = []
for (const grp of groups) {
  console.log(`\n${grp.title}: ${grp.cards.length}`)
  const lines: string[] = []
  // Each question as Google answered it, to choose again with no Google
  // (scripts/exam/match.mts).
  const cases: Record<string, unknown>[] = []
  const counts: Record<string, number> = {}
  const tally = (k: string) => (counts[k] = (counts[k] ?? 0) + 1)
  for (const card of grp.cards) {
    await pause(400)
    let page: ReturnType<typeof parseMikvahOrgPage> = null
    try {
      page = parseMikvahOrgPage(await get(card.url), card.url)
    } catch (err) {
      lines.push(`${card.name} (${card.address}) → its page couldn’t be read: ${err instanceof Error ? err.message : err}`)
      tally('page unread')
      continue
    }
    if (!page) {
      lines.push(`${card.name} (${card.address}) → its page gives no name or address`)
      tally('page gives no address')
      continue
    }
    const st = state(page.region)
    const inArea = (a: string) => (st ? new RegExp(`, ${st} \\d{5}|, ${st},|, ${st}$`).test(a) : true)
    let choice: ReturnType<typeof chooseMikvah>
    let found = 0
    let asked: unknown[] = []
    try {
      const all = await search(`${page.name}, ${page.address}`)
      found = all.length
      asked = all
      choice = chooseMikvah(page, all, inArea)
    } catch (err) {
      lines.push(`${page.name} (${page.address}) → Google failed: ${err instanceof Error ? err.message : err}`)
      tally('Google failed')
      continue
    }
    const g = choice.place
    const head = g ? choice.how : choice.building ? 'in a building Google has, no place of its own' : choice.how.replace(/^waits for a person: /, '').split(/ Google| at \d/)[0]
    tally(g ? `Google has it: ${head.split(' (')[0]}` : `no Google place: ${choice.building ? 'it is in a building Google has' : found ? 'Google has nothing at its address' : 'Google found nothing'}`)
    // Which of the guide's own it is: the same Google place, the same
    // address, or the same name.
    const mine = ours.find((o) => (g && o.placeId === g.placeId) || sameSpot(page!.address, o.address) || doorsOff(page!.address, o.address) !== null || sameName(mikvahNameWords(o.name), page!.name))
    const near = page.lat !== null && page.lng !== null ? miles(page.lat, page.lng, PHILLY.lat, PHILLY.lng) : null
    if (!mine && near !== null && near <= PHILLY_MILES) tally('near Philly, not ours')
    const facts = [
      page.near && `near ${page.near}`,
      page.phones.length && `phone ${page.phones.join(', ')}`,
      page.contact && `contact ${page.contact}`,
      page.schedule && `schedule “${page.schedule}”`,
      page.shul && `shul ${page.shul}`,
      page.supervision && `supervision ${page.supervision}`,
      page.email && `email ${page.email}`,
      page.website && `website ${page.website}`,
      page.handicapAccess && `access “${page.handicapAccess}”`,
      page.lat === null && 'no map point',
    ].filter(Boolean).join(' · ')
    const offered = !g && choice.offered.length ? `   [Google offered: ${choice.offered.slice(0, 3).map((c) => `${c.name}, ${c.address}`).join('; ')}]` : ''
    lines.push(
      `${page.name} (${page.address})${facts ? ` · ${facts}` : ''}\n   → Google (${found} found): ${g ? `${g.name}, ${g.address} → ${choice.how}` : `— → ${choice.how}`}${offered}\n   → ${mine ? `ours: ${mine.name}, ${mine.address}` : near !== null && near <= PHILLY_MILES ? `ours: we don’t have it (${near.toFixed(1)} miles from Center City)` : 'outside Philly’s area'}\n   ${card.url}`,
    )
    if (mine) tally('one of ours')
    cases.push({ text: lines[lines.length - 1], mikvah: { name: page.name, address: page.address, region: page.region }, state: st, found: asked, got: g ? { placeId: g.placeId, name: g.name, address: g.address, how: choice.how } : { how: choice.how, building: choice.building?.name ?? null } })
  }
  const dir = path.join(root, 'items', grp.id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines }, null, 1))
  writeFileSync(path.join(dir, 'cases.json'), JSON.stringify(cases, null, 1))
  writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: `mikvah.org · ${grp.title}: ${grp.cards.length}`, url: `${MIKVAH_ORG}/directory/united_states` }, null, 1))
  console.log(' ', counts)
  summary.push({ group: grp.title, mikvahs: grp.cards.length, ...counts })
  writeFileSync(path.join(root, 'summary.json'), JSON.stringify(summary, null, 1))
}
// Which of the guide's own mikvah.org doesn't list.
console.log(`\n${calls} Google calls; the guide's own: ${ours.map((o) => o.name).join(', ')}`)
