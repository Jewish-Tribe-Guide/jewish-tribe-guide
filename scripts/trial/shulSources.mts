// The shul sources trial (Dec 22): where can shuls be found from? The user:
// "no one place will have all shuls… we could piece together a bunch of
// different sites", with each shul's own website and Google saying whether
// it still runs. A list here only has to say a shul may exist.
//
//   npx tsx scripts/trial/shulSources.mts <trial-name>
//
// Around Philly (30 miles of Center City), each source's shuls, set beside
// each other and beside the guide's own, so it shows how many of ours each
// finds and what each adds:
// - Google: its places of the kind "synagogue" around five centres;
// - the OU's synagogue finder: the list its own page loads;
// - Young Israel's branch finder: the search its own page makes;
// - GoDaven: its search, used in a browser as a visitor would, for the
//   nearest fifty its map shows.
// - Chabad's centers list, which its robots file allows by name
//   (/api/v2/chabadorg/centers/): every centre with its map point and kind;
// - Reconstructing Judaism's directory page: each congregation's name, town
//   and website, with no address, so it only adds its word to a place
//   another source has found.
// Not read: USCJ's and URJ's finders put a bot check in front of the page
// ("Performing security verification"), and this trial doesn't get past
// one. Only where a shul is, its name and its website are taken, never a
// person's phone or email.
//
// Reads only: production through the read key, before any other request;
// after that, anything aimed at the database is refused. Then judge it:
// JUDGE_KIND=places npx tsx scripts/trial/judge.mts <trial>

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from '@playwright/test'
import { readLiveWithReadKey } from '../liveReadKey.mjs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const googleKey = process.env.GOOGLE_MAPS_SERVER_KEY
const [name] = process.argv.slice(2)
if (!name || !googleKey) {
  console.error('Usage: npx tsx scripts/trial/shulSources.mts <trial-name>; needs GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}

type Shul = { source: string; name: string; address: string; lat: number | null; lng: number | null; website?: string; note?: string }

// The guide's own shuls: any page with minyan times.
readLiveWithReadKey()
const live = createClient(process.env.PROD_SUPABASE_URL!, process.env.PROD_SUPABASE_READ_KEY!, { auth: { persistSession: false } })
const { data: cats, error: catErr } = await live.from('category').select('id, community_id, fields').eq('community_id', 'philly')
if (catErr) throw catErr
const shulPages = (cats ?? []).filter((c) => (c.fields as { type: string }[]).some((f) => f.type === 'minyanim')).map((c) => c.id)
const { data: rows, error } = await live.from('resource').select('name, address, details, category').eq('community_id', 'philly').eq('status', 'approved').in('category', shulPages)
if (error) throw error
const ours: Shul[] = (rows ?? []).map((r) => {
  const d = (r.details ?? {}) as { geo?: { lat?: number; lng?: number }; website?: string }
  return { source: 'ours', name: r.name as string, address: (r.address as string) ?? '', lat: d.geo?.lat ?? null, lng: d.geo?.lng ?? null, website: d.website }
})

const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { sameSpot, sharesName, sameName } = await import('../../src/lib/placeMatch')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')

const PHILLY = { lat: 39.9526, lng: -75.1652 }
const MILES = 30
const miles = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}
const near = (s: Shul) => s.lat !== null && s.lng !== null && miles(s.lat, s.lng, PHILLY.lat, PHILLY.lng) <= MILES
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
const failed: string[] = []

// ── Google: places of the kind "synagogue", around five centres ────────────
let calls = 0
async function google(): Promise<Shul[]> {
  const centres = [PHILLY, { lat: 40.005, lng: -75.235 }, { lat: 40.07, lng: -75.05 }, { lat: 39.92, lng: -75.0 }, { lat: 40.075, lng: -75.13 }]
  const seen = new Map<string, Shul>()
  for (const c of centres) {
    let token = ''
    for (let page = 0; page < 3; page++) {
      calls++
      const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${c.lat},${c.lng}&radius=20000&type=synagogue&key=${googleKey}${token ? `&pagetoken=${token}` : ''}`
      const d = (await (await fetch(url, { signal: AbortSignal.timeout(20_000) })).json()) as { status: string; next_page_token?: string; results?: { place_id: string; name?: string; vicinity?: string; business_status?: string; geometry?: { location?: { lat: number; lng: number } } }[] }
      for (const r of d.results ?? []) {
        seen.set(r.place_id, { source: 'Google', name: r.name ?? '', address: r.vicinity ?? '', lat: r.geometry?.location?.lat ?? null, lng: r.geometry?.location?.lng ?? null, note: r.business_status === 'CLOSED_PERMANENTLY' ? 'closed for good' : r.business_status === 'CLOSED_TEMPORARILY' ? 'temporarily closed' : undefined })
      }
      if (!d.next_page_token) break
      token = d.next_page_token
      // Google's next page isn't ready at once.
      await pause(2200)
    }
  }
  return [...seen.values()]
}

// ── The OU's synagogue finder: the list its own page loads ─────────────────
async function ou(): Promise<Shul[]> {
  const out: Shul[] = []
  for (const state of ['PA', 'NJ', 'DE']) {
    const url = `https://schools-api.ouapis.org/public/community-resource?page=1&limit=500&order=id&direction=asc&name=&state=${state}&city=&type=&zip=0`
    const d = (await (await fetch(url, { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(30_000) })).json()) as { results?: Record<string, unknown>[] }
    for (const r of d.results ?? []) {
      if (r.type !== 'synagogue' || r.is_active === false) continue
      const a = (r.address ?? {}) as Record<string, string>
      out.push({
        source: 'OU',
        name: String(r.name ?? ''),
        address: [a.Street, a.City, [a.State, a.Zip].filter(Boolean).join(' ')].filter(Boolean).join(', '),
        lat: Number(r.latitude) || null,
        lng: Number(r.longitude) || null,
        website: String(r.website ?? '') || undefined,
        note: [r.movement && `movement: ${r.movement}`, r.is_ou_member ? 'OU member' : ''].filter(Boolean).join(', ') || undefined,
      })
    }
  }
  return out
}

// ── Young Israel's branch finder: the search its own page makes ────────────
async function youngIsrael(): Promise<Shul[]> {
  const url = `https://youngisrael.org/wp-admin/admin-ajax.php?action=store_search&lat=${PHILLY.lat}&lng=${PHILLY.lng}&max_results=100&search_radius=50&autoload=0`
  const d = (await (await fetch(url, { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(30_000) })).json()) as Record<string, string>[]
  return d.map((r) => ({ source: 'Young Israel', name: r.store, address: [r.address, r.city, r.state].filter(Boolean).join(', '), lat: Number(r.lat) || null, lng: Number(r.lng) || null, website: r.url || undefined }))
}

// ── GoDaven: its search, in a browser, as a visitor uses it ────────────────
async function goDaven(): Promise<Shul[]> {
  const browser = await chromium.launch({ headless: true })
  try {
    const ctx = await browser.newContext({ geolocation: { latitude: PHILLY.lat, longitude: PHILLY.lng }, permissions: ['geolocation'], viewport: { width: 1280, height: 900 } })
    const page = await ctx.newPage()
    let pins: Record<string, unknown>[] = []
    page.on('response', async (r) => {
      if (!r.url().includes('/shuls/radius-search')) return
      const d = (await r.json().catch(() => null)) as { pins?: Record<string, unknown>[] } | null
      if (d?.pins && d.pins.length >= pins.length) pins = d.pins
    })
    await page.goto('https://www.godaven.com/search', { waitUntil: 'domcontentloaded', timeout: 45_000 })
    await page.waitForTimeout(4000)
    const box = page.locator('input[type="text"], input:not([type])').first()
    await box.click()
    await box.fill('Philadelphia, PA')
    await page.waitForTimeout(2500)
    await page.getByText('Philadelphia, PA, USA', { exact: true }).first().click()
    await page.waitForTimeout(6000)
    // Its own distance filter, set as wide as this trial looks.
    await page.getByText('5 Miles', { exact: false }).first().click()
    await page.waitForTimeout(1200)
    await page.locator('input[type="number"]').first().fill(String(MILES))
    await page.getByText('Apply', { exact: true }).first().click()
    await page.waitForTimeout(8000)
    return pins.map((p) => {
      const at = ((p.location_point ?? {}) as { coordinates?: number[] }).coordinates ?? []
      return { source: 'GoDaven', name: String(p.name ?? ''), address: String(p.formatted_address ?? '').replace(/, USA$/, ''), lat: at[1] ?? null, lng: at[0] ?? null, note: [p.shul_nusach && `nusach: ${p.shul_nusach}`, p.location_status === 'unconfirmed' ? 'location unconfirmed' : ''].filter(Boolean).join(', ') || undefined }
    })
  } finally {
    await browser.close()
  }
}

// ── Chabad's centers list, allowed by its robots file ──────────────────────
/** The kinds of centre that hold services; a day camp or a senior centre
 *  isn't a shul. */
const CHABAD_KINDS = /^(chabad house|campus chabad house|synagogue|israeli center|russian jewry center)$/i
async function chabad(): Promise<Shul[]> {
  const d = (await (await fetch('https://www.chabad.org/api/v2/chabadorg/centers/', { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(60_000) })).json()) as { data?: Record<string, unknown>[] }
  return (d.data ?? []).flatMap((r) => {
    const kind = ((r['center-type'] ?? {}) as { name?: string }).name ?? ''
    const at = (r.coordinates ?? {}) as { latitude?: number; longitude?: number }
    if (!CHABAD_KINDS.test(kind) || !at.latitude || !at.longitude) return []
    return [{ source: 'Chabad', name: String(r.name ?? ''), address: String(r.city ?? ''), lat: at.latitude, lng: at.longitude, note: `${kind}; movement: Chabad (Orthodox)` }]
  })
}

// ── Reconstructing Judaism's directory: names, towns and websites ──────────
async function reconstructing(): Promise<Shul[]> {
  // Its robots file asks AI readers for five seconds between requests.
  await pause(5000)
  const html = await (await fetch('https://www.reconstructingjudaism.org/directory/', { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(60_000) })).text()
  const out: Shul[] = []
  // A state's fold, then its congregations: a heading, a town, a website.
  const folds = html.split('jet-toggle__label-text">').slice(1)
  for (const fold of folds) {
    const state = fold.slice(0, fold.indexOf('<')).trim()
    if (!/^(Pennsylvania|New Jersey|Delaware)$/.test(state)) continue
    for (const m of fold.matchAll(/<h2[^>]*>\s*<a href="[^"]*\/organization\/[^"]*">([^<]+)<\/a>\s*<\/h2>([\s\S]*?)(?=<h2|$)/g)) {
      const town = /fa-map-marker-alt[\s\S]*?jet-listing-dynamic-field__content"\s*>([^<]*)</.exec(m[2])?.[1]?.trim() ?? ''
      const site = [...m[2].matchAll(/href="(https?:\/\/[^"]+)"/g)].map((x) => x[1]).find((u) => !u.includes('reconstructingjudaism.org'))
      out.push({ source: 'Reconstructing', name: m[1].replace(/&amp;/g, '&').replace(/&#8217;/g, '’').trim(), address: [town, state].filter(Boolean).join(', '), lat: null, lng: null, website: site, note: 'movement: Reconstructionist' })
    }
  }
  return out
}

const sources: [string, () => Promise<Shul[]>][] = [['Google', google], ['OU', ou], ['Young Israel', youngIsrael], ['Chabad', chabad], ['Reconstructing', reconstructing], ['GoDaven', goDaven]]
const all: Shul[] = [...ours]
const counts: Record<string, { read: number; near: number }> = {}
const unplaced: Shul[] = []
for (const [label, read] of sources) {
  try {
    const got = await read()
    // A list with no map points (Reconstructing Judaism's) is set aside:
    // it adds its word to a place another source has found.
    const here = got.filter(near)
    unplaced.push(...got.filter((s) => s.lat === null))
    counts[label] = { read: got.length, near: here.length }
    all.push(...here)
    console.log(`${label}: ${got.length} read, ${here.length} within ${MILES} miles`)
  } catch (err) {
    failed.push(`${label}: ${err instanceof Error ? err.message : err}`)
    console.log(`${label} failed: ${err instanceof Error ? err.message : err}`)
  }
}

// ── One place across the sources ───────────────────────────────────────────
// The same place: within about 150 yards and sharing a word of its name,
// or at the same street number within a mile, or the same name within a
// quarter mile.
const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase())
const same = (a: Shul, b: Shul) => {
  const d = a.lat !== null && a.lng !== null && b.lat !== null && b.lng !== null ? miles(a.lat, a.lng, b.lat, b.lng) : null
  if (d !== null && d <= 0.09 && (sharesName(a.name, b.name) || sameSpot(a.address, b.address))) return true
  if (sameSpot(a.address, b.address) && (d === null || d <= 1)) return true
  return d !== null && d <= 0.25 && (sameName(a.name, b.name) || sameName(b.name, a.name))
}
const places: Shul[][] = []
for (const s of all) {
  const at = places.find((p) => p.some((q) => same(q, s)))
  if (at) at.push(s)
  else places.push([s])
}
// A list entry with only a town: the place of that name in that town.
const town = (s: Shul) => s.address.split(',')[0].trim().toLowerCase()
const nowhere: Shul[] = []
for (const s of unplaced) {
  const at = places.find((p) => p.some((q) => (sameName(s.name, q.name) || sameName(q.name, s.name)) && (!town(s) || q.address.toLowerCase().includes(town(s)))))
  if (at) {
    at.push(s)
    counts[s.source].near++
  } else nowhere.push(s)
}
const has = (p: Shul[], src: string) => p.some((s) => s.source === src)
const labels = sources.map(([l]) => l)

const root = path.resolve('trials', name)
const write = (id: string, heading: string, lines: string[]) => {
  const dir = path.join(root, 'items', id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines }, null, 1))
  writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: heading, url: '' }, null, 1))
}
const line = (p: Shul[]) => {
  const first = p.find((s) => s.source === 'ours') ?? p.find((s) => s.source === 'Google') ?? p[0]
  const sites = [...new Set(p.map((s) => s.website).filter(Boolean))]
  const notes = p.filter((s) => s.note).map((s) => `${s.source}: ${s.note}`)
  const names = [...new Set(p.filter((s) => s !== first).map((s) => `${s.source} calls it “${title(s.name)}”`))].filter((n) => !n.includes(`“${title(first.name)}”`))
  return `${title(first.name)} (${first.address}) · in: ${['ours', ...labels].filter((l) => has(p, l)).join(', ')}${sites.length ? ` · website ${sites[0]}` : ''}${notes.length ? ` · ${notes.join('; ')}` : ''}${names.length ? `\n   ${names.join('; ')}` : ''}`
}
const mine = places.filter((p) => has(p, 'ours'))
const others = places.filter((p) => !has(p, 'ours'))
const several = others.filter((p) => new Set(p.map((s) => s.source)).size >= 2)
const single = (l: string) => others.filter((p) => new Set(p.map((s) => s.source)).size === 1 && has(p, l))
write('01-ours', `The guide's ${mine.length} shuls, and which sources have each`, mine.map(line))
write('02-in-two-or-more', `Not in the guide, in two or more sources: ${several.length}`, several.map(line))
labels.forEach((l, i) => write(`0${i + 3}-only-${l.toLowerCase().replace(/ /g, '-')}`, `Not in the guide, only in ${l}: ${single(l).length}`, single(l).map(line)))
write('09-no-address', `In a list that gives no address, and matched to nothing found: ${nowhere.length}`, nowhere.map((s) => `${s.name} (${s.address}) · in: ${s.source}${s.website ? ` · website ${s.website}` : ''}`))

const summary = {
  ours: mine.length,
  within: `${MILES} miles of Center City`,
  sources: Object.fromEntries(labels.map((l) => [l, { ...counts[l], ofOurs: mine.filter((p) => has(p, l)).length, notOurs: others.filter((p) => has(p, l)).length, onlyHere: single(l).length }])),
  notOursInTwoOrMore: several.length,
  oursNoSourceHas: mine.filter((p) => new Set(p.map((s) => s.source)).size === 1).map((p) => p[0].name),
  failed,
  googleCalls: calls,
}
// Every place with who has it, for the confirming step (shulConfirm.mts).
writeFileSync(path.join(root, 'places.json'), JSON.stringify(places, null, 1))
writeFileSync(path.join(root, 'summary.json'), JSON.stringify(summary, null, 1))
console.log(JSON.stringify(summary, null, 1))
