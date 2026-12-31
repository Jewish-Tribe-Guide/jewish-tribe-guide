// Finding a new city's kosher places from its name alone (design step 4,
// Dec 31). Which way leads to who certifies there, and to their list?
//
//   npx tsx scripts/trial/kosherFinder.mts <trial-name> "<City, State>" --shuls=<finder-trial>
//
// Three ways, each written down on its own:
//   1. the city's shuls (shulFinder.mts found them): links on their own
//      sites that say kosher, kashrut or vaad;
//   2. Google asked for certifiers around the city ("vaad hakashrus",
//      "kosher certification");
//   3. Google asked for kosher places around it, and who each one's own
//      site says certifies it (supervisionSaid.ts, kosherAgencies.ts).
// Finds the pages only; the list reader is then tried on them. Public
// pages and Google only: no database.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

for (const f of ['.env.local']) if (existsSync(f)) process.loadEnvFile(f)
const [trial, city] = process.argv.slice(2)
const from = process.argv.find((a) => a.startsWith('--shuls='))?.slice(8)
if (!trial || !city || !from) throw new Error('usage: kosherFinder.mts <trial> "<City, State>" --shuls=<finder-trial>')
const { load } = await import('../../src/lib/pageFinder')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { htmlToText } = await import('../../src/lib/menuReader')
const { supervisionSaid } = await import('../../src/lib/supervisionSaid')
const { agencyNamed, listLinksOn } = await import('../../src/lib/kosherAgencies')
const key = process.env.GOOGLE_MAPS_SERVER_KEY
const MILES = 25
const out = path.resolve('trials', trial)
mkdirSync(out, { recursive: true })

type G = { place_id: string; name: string; formatted_address: string; business_status?: string; types: string[]; geometry: { location: { lat: number; lng: number } } }
const google = async (what: string, q: string) => (await (await fetch(`https://maps.googleapis.com/maps/api/${what}/json?${q}&key=${key}`, { signal: AbortSignal.timeout(15_000) })).json())
const at = (await google('geocode', `address=${encodeURIComponent(city)}`)).results?.[0]?.geometry.location
if (!at) throw new Error(`Google doesn’t know ${city}`)
const rad = Math.PI / 180
const miles = (p: { lat: number; lng: number }) => 3959 * Math.acos(Math.min(1, Math.sin(p.lat * rad) * Math.sin(at.lat * rad) + Math.cos(p.lat * rad) * Math.cos(at.lat * rad) * Math.cos((p.lng - at.lng) * rad)))
const ask = async (q: string) => ((await google('place/textsearch', `query=${encodeURIComponent(`${q} in ${city}`)}&location=${at.lat},${at.lng}&radius=40000`)).results as G[] ?? []).filter((g) => miles(g.geometry.location) <= MILES && g.business_status !== 'CLOSED_PERMANENTLY')
async function many<A, B>(list: readonly A[], n: number, f: (a: A) => Promise<B>): Promise<B[]> {
  const r: B[] = []; let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; r[k] = await f(list[k]) } }))
  return r
}
const siteOf = async (id: string) => (await google('place/details', `place_id=${id}&fields=website`)).result?.website as string | undefined

const renderer = pageRenderer()
const SAYS = /\b(kosher|kashru[ts]h?|kashrus|vaad|hechsher|hashgacha)\b/i
const NOT = /\b(login|passover sale|donate|chametz|kosher kitchen rental)\b/i
/** Links whose words or address say kosher. */
const kosherLinks = (html: string, base: string) => {
  const got = new Map<string, string>()
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const words = htmlToText(m[2]).replace(/\s+/g, ' ').trim()
    let u: URL
    try { u = new URL(m[1].replace(/&amp;/g, '&'), base) } catch { continue }
    if (!/^https?:$/.test(u.protocol)) continue
    const where = decodeURIComponent(`${u.hostname} ${u.pathname}`).replace(/[-_/.]+/g, ' ')
    if ((SAYS.test(words) || SAYS.test(where)) && !NOT.test(`${words} ${where}`)) got.set(u.toString(), words.slice(0, 80))
  }
  return [...got].map(([url, words]) => ({ url, words }))
}
const mentions = (t: string) => (t.match(/kosher|kashru|supervision|certified/gi) ?? []).length

try {
  const shuls = JSON.parse(readFileSync(path.resolve('trials', from, 'shuls.json'), 'utf8')) as { shul: string; website: string }[]
  const [viaShuls, certifiers, kosher] = await Promise.all([
    many(shuls, 2, async (s) => {
      const why: string[] = []
      const p = await load(s.website, (u) => renderer.render!(u, (t) => why.push(JSON.stringify(t)))).catch(() => null)
      if (!p) console.log(`   didn’t open: ${s.shul} ${s.website} ${why.join(' ')}`)
      if (!p) return { shul: s.shul, opened: false, links: [] as { url: string; words: string; saysKosher: number }[] }
      const links = kosherLinks(p.html, p.url).slice(0, 4)
      return { shul: s.shul, opened: true, links: await many(links, 1, async (l) => { const q = await load(l.url, renderer.render).catch(() => null); return { ...l, saysKosher: q ? mentions(htmlToText(q.html)) : -1 } }) }
    }),
    Promise.all(['vaad hakashrus', 'kosher certification agency', 'kashrut council'].map(ask)).then((r) => many([...new Map(r.flat().map((g) => [g.place_id, g])).values()], 6, async (g) => ({ name: g.name, address: g.formatted_address, website: (await siteOf(g.place_id)) ?? null }))),
    Promise.all(['kosher restaurant', 'kosher bakery', 'kosher grocery', 'kosher deli', 'kosher catering'].map(ask)).then((r) => many([...new Map(r.flat().map((g) => [g.place_id, g])).values()], 6, async (g) => {
      const website = (await siteOf(g.place_id)) ?? null
      const p = website ? await load(website, null).catch(() => null) : null
      const text = p ? htmlToText(p.html) : ''
      const said = p ? supervisionSaid(text) : null
      return { name: g.name, address: g.formatted_address, website, saysKosher: mentions(text), said: said?.agency ?? null, list: said ? agencyNamed(said.agency)?.list ?? null : null }
    })),
  ])
  const agencySites = await many(certifiers.filter((c) => c.website), 6, async (c) => { const p = await load(c.website!, null).catch(() => null); return { ...c, lists: p ? listLinksOn(p.html, p.url).slice(0, 3) : [], saysKosher: p ? mentions(htmlToText(p.html)) : -1 } })
  writeFileSync(path.join(out, 'found.json'), JSON.stringify({ city, viaShuls, agencySites, kosher }, null, 1))
  console.log(`== ${city}\n1. the shuls’ own sites (${viaShuls.filter((s) => s.opened).length} of ${viaShuls.length} opened)`)
  for (const s of viaShuls) for (const l of s.links) console.log(`   ${s.shul}: “${l.words}” ${l.url} · says kosher ${l.saysKosher}×`)
  console.log('2. certifiers on Google'); for (const c of agencySites) console.log(`   ${c.name} · ${c.address} · ${c.website} · says kosher ${c.saysKosher}× · lists ${c.lists.join(' ')}`)
  console.log(`3. kosher places on Google (${kosher.length})`); for (const k of kosher) console.log(`   ${k.name} · ${k.address.split(',').slice(0, 2)} · says kosher ${k.saysKosher}×${k.said ? ` · under ${k.said}` : ''}${k.list ? ` → ${k.list}` : ''}`)
} finally { await (renderer as unknown as { close?: () => Promise<void> }).close?.() }
process.exit(0)
