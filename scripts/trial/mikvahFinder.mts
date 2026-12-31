// Finding a new city's mikvahs from its name alone (design step 4, Dec 31).
//
//   npx tsx scripts/trial/mikvahFinder.mts <trial-name> "<City, State>" --shuls=<finder-trial>
//
// Three ways, each on its own: mikvah.org's directory (every card, those
// within 25 miles kept), Google asked for "mikvah" around the city, and
// links on the city's shuls' own sites that say mikvah. Then each one's
// page is asked for the word that settles it. Public pages and Google
// only: no database.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [trial, city] = process.argv.slice(2)
const from = process.argv.find((a) => a.startsWith('--shuls='))?.slice(8)
if (!trial || !city || !from) throw new Error('usage: mikvahFinder.mts <trial> "<City, State>" --shuls=<finder-trial>')
const { MIKVAH_ORG, mikvahOrgCards, parseMikvahOrgPage } = await import('../../src/lib/mikvahOrg')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { load } = await import('../../src/lib/pageFinder')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { htmlToText } = await import('../../src/lib/menuReader')
const key = process.env.GOOGLE_MAPS_SERVER_KEY
const MILES = 25
type At = { lat: number; lng: number }
const google = async (what: string, q: string) => (await (await fetch(`https://maps.googleapis.com/maps/api/${what}/json?${q}&key=${key}`, { signal: AbortSignal.timeout(15_000) })).json())
const geocode = async (a: string) => (await google('geocode', `address=${encodeURIComponent(a)}`)).results?.[0] as { geometry: { location: At }; address_components: { types: string[]; long_name: string; short_name: string }[] } | undefined
const middle = await geocode(city)
if (!middle) throw new Error(`Google doesn’t know ${city}`)
const at = middle.geometry.location
const rad = Math.PI / 180
const miles = (p: At) => 3959 * Math.acos(Math.min(1, Math.sin(p.lat * rad) * Math.sin(at.lat * rad) + Math.cos(p.lat * rad) * Math.cos(at.lat * rad) * Math.cos((p.lng - at.lng) * rad)))

// The state's own cards, and its neighbours' within reach: a card's
// address is a street with no town, so the town is read from its link.
const state = middle.address_components.find((c) => c.types.includes('administrative_area_level_1'))!
const near = [state.long_name, state.short_name, ...(process.argv.find((a) => a.startsWith('--also='))?.slice(7).split(',') ?? [])].map((s) => s.toLowerCase().replace(/ /g, '-'))
const res = await fetch(`${MIKVAH_ORG}/directory/united_states`, { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(30_000) })
const cards = res.ok ? mikvahOrgCards(await res.text()) : []
const mine = cards.filter((c) => near.includes(c.url.split('/')[5]?.toLowerCase() ?? ''))
const placed = await Promise.all(mine.map(async (c) => {
  const [, , , , , st, town] = c.url.split('/')
  const g = await geocode(`${c.address}, ${decodeURIComponent(town ?? '').replace(/-/g, ' ')}, ${st}`)
  return { ...c, miles: g ? Math.round(miles(g.geometry.location)) : null }
}))
const org = []
for (const c of placed.filter((p) => p.miles !== null && p.miles <= MILES)) {
  const r = await fetch(c.url, { headers: WATCH_FETCH_HEADERS, signal: AbortSignal.timeout(30_000) }).catch(() => null)
  const p = r?.ok ? parseMikvahOrgPage(await r.text(), c.url) : null
  org.push({ name: c.name, address: p?.address ?? c.address, website: (p as { website?: string } | null)?.website ?? null, miles: c.miles, url: c.url })
}
const g = ((await google('place/textsearch', `query=${encodeURIComponent(`mikvah in ${city}`)}&location=${at.lat},${at.lng}&radius=40000`)).results ?? []) as { place_id: string; name: string; formatted_address: string; business_status?: string; geometry: { location: At } }[]
const onGoogle = g.filter((x) => miles(x.geometry.location) <= MILES && x.business_status !== 'CLOSED_PERMANENTLY').map((x) => ({ name: x.name, address: x.formatted_address, miles: Math.round(miles(x.geometry.location)), saysMikvah: /mikv/i.test(x.name) }))

const renderer = pageRenderer()
const shuls = JSON.parse(readFileSync(path.resolve('trials', from, 'shuls.json'), 'utf8')) as { shul: string; website: string }[]
const said: { shul: string; opened: boolean; links: { url: string; words: string; address: string | null }[] }[] = []
let i = 0
await Promise.all([0, 1].map(async () => {
  while (i < shuls.length) {
    const s = shuls[i++]
    const p = await load(s.website, renderer.render).catch(() => null)
    const links = new Map<string, string>()
    for (const m of p?.html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi) ?? []) {
      const words = htmlToText(m[2]).replace(/\s+/g, ' ').trim()
      if (!/mikv/i.test(`${m[1]} ${words}`) || /mikvah\.org\/(?!mikva)/i.test(m[1])) continue
      try { const u = new URL(m[1].replace(/&amp;/g, '&'), p!.url); if (/^https?:$/.test(u.protocol)) links.set(u.toString(), words.slice(0, 60)) } catch { /* not an address */ }
    }
    const read = []
    for (const [url, words] of [...links].slice(0, 2)) {
      const q = await load(url, renderer.render).catch(() => null)
      const t = q ? htmlToText(q.html).replace(/\s+/g, ' ') : ''
      const where = [...t.matchAll(/\b\d{1,5}\s+(?:[NSEW]\.?\s+|South\s+|North\s+|East\s+|West\s+)?[A-Z0-9][\w.]*(?:\s+[A-Z][\w.]*){0,3}\s+(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Boulevard|Blvd|Way|Court|Ct)\b/g)].map((m) => ({ a: m[0], near: Math.min(...[...t.matchAll(/mikv/gi)].map((k) => Math.abs(k.index! - m.index!))) })).sort((a, b) => a.near - b.near)[0]
      read.push({ url, words, address: where && where.near < 400 ? where.a : null })
    }
    said.push({ shul: s.shul, opened: !!p, links: read })
  }
}))
await renderer.close()
mkdirSync(path.resolve('trials', trial), { recursive: true })
writeFileSync(path.resolve('trials', trial, 'found.json'), JSON.stringify({ city, org, onGoogle, said }, null, 1))
console.log(`== ${city}\n1. mikvah.org (${res.status}; ${cards.length} cards, ${mine.length} in ${near[0]}, ${placed.filter((p) => p.miles === null).length} not placed)`)
for (const o of org) console.log(`   ${o.name} · ${o.address} · ${o.miles} miles · ${o.website ?? 'no website'}`)
console.log('2. Google'); for (const o of onGoogle) console.log(`   ${o.saysMikvah ? '' : '(not by name) '}${o.name} · ${o.address} · ${o.miles} miles`)
console.log(`3. the shuls’ sites (${said.filter((s) => s.opened).length} of ${said.length} opened)`)
for (const s of said) for (const l of s.links) console.log(`   ${s.shul}: “${l.words}” ${l.url} · ${l.address ?? 'no address by it'}`)
process.exit(0)
