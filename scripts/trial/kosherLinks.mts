// The kosher list trial's fourth step (Dec 21): a list that gives a place
// no street address often links it somewhere that does: its page on the
// agency's site (Keystone-K, OU), its letter of certification (Star-K) or
// its own website (Lighthouse, some of Mekor's). The user: "I imagine
// somewhere on the site they use a real address it might just be harder to
// find." For each place a list read gave no street number, this finds the
// place on the list page with its links kept, asks which link is that
// place's own, follows it, reads the address there, and asks Google again
// with it, beside what Google said from the list's words alone. Reads only:
// writes nothing anywhere but the trial's folder.
//
//   npx tsx scripts/trial/kosherLinks.mts <read-trial> <links-trial> [--only <item>]
//
// Map pins (Dec 21): some agencies draw each place's branches on a map on
// its page (VKM's, a Wix map) and write no address in the page's words.
// The pins carry an address, so each page the list links on its own site
// is opened in a browser and the map's data read as it loads. A pin
// belongs to the place its title names, else to the place its page is
// titled for, so a page reused for another place (VKM's Pizza Palace page
// is Caffè Aronne's) gives its pins to the place they name. A pin with no
// street number is left out (VKM's Baked by Bracha pin is "Lakewood, CA").
// The list's own towns can't judge the rest: VKM's says only "New York"
// for BloomBar, whose pins are in Deal and Brooklyn. Google still has to
// have the place at a pin's street number. Each pin left is a branch the
// match step looks for on its own.
//
// Google Maps links (Dec 21): a list that links each place to Google Maps
// (Mekor's "Map") names Google's place outright. Every place's link is
// opened, street number or not, to Google's place (by its place id, or the
// number a short link opens to), and kept in maps-links.json for the match
// step, which takes it only when its name, town and street number agree:
// Mekor's link for Shevy's on Spring Garden opens a Babka Paradise in New
// York, and the Brazilian BBQ's opens Mikveh Israel, where the truck parks.
// IKC's map is drawn from the addresses on its cards and OU's from the
// addresses its list gives, so neither has more to read.
//
// Then judge it: JUDGE_KIND=places npx tsx scripts/trial/judge.mts <links-trial>

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { extractText, getDocumentProxy } from 'unpdf'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [readTrial, linksTrial] = process.argv.slice(2)
const onlyAt = process.argv.indexOf('--only')
const only = onlyAt > 0 ? process.argv[onlyAt + 1] : null
const apiKey = process.env.OPENAI_API_KEY
const googleKey = process.env.GOOGLE_MAPS_SERVER_KEY
if (!readTrial || !linksTrial || !apiKey || !googleKey) {
  console.error('Usage: npx tsx scripts/trial/kosherLinks.mts <read-trial> <links-trial>; needs OPENAI_API_KEY and GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { htmlToText } = await import('../../src/lib/menuReader')
const { pageRenderer, isChallenge } = await import('../../src/lib/renderPage')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { DEFAULT_READER_MODEL } = await import('../../src/lib/readQuestion')
const { namesOverlap } = await import('../../src/lib/googlePlaces')
const { quoteOn } = await import('../../src/lib/quoteCheck')
const model = process.env.TRIAL_MODEL ?? DEFAULT_READER_MODEL

type Place = { name: string; address?: string; city?: string; state?: string; kind?: string }
type Found = { name: string; address: string; status: string; types: string[] } | null

const bare = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')
/** A street number. Queens' "80-02" (up to three digits, a dash, two)
 *  and a map pin's "8002" are one; "4032-34" is a range, read as 4032. */
const number = (a: string) => {
  const m = a.match(/\b(\d+)(?:-(\d+))?[a-z]?\b/i)
  return !m ? null : m[2] && m[1].length <= 3 && m[2].length === 2 ? m[1] + m[2] : m[1]
}
/** A street number somewhere in it, in any order: "2471 Albany Ave.",
 *  "290 8th Avenue", "7002-A Reisterstown Road", "Hahaganah 21". A ZIP code
 *  or a P.O. box is not one. */
const hasStreetNumber = (a = '') => /\d/.test(a.replace(/\b\d{5}(-\d{4})?\b/g, '').replace(/\bp\.?\s*o\.?\s*box\s*\d+/gi, ''))
const spread = <T,>(xs: T[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.floor((i * xs.length) / n)]))
const PER_LIST = 30
// KCL gives names only, and its PDF is Lakewood's (as kosherGoogle.mts).
const TOWN: Record<string, string> = { kcl: 'Lakewood, NJ' }

const renderer = pageRenderer()

type Pin = { title: string; address: string; page: string; pageTitle: string }
let pinBrowser: Promise<import('@playwright/test').Browser> | null = null
/** The pins of any map a page draws: a Wix map's data ("locations", each
 *  with an address and coordinates), caught as the page loads it. */
async function pinsOf(url: string): Promise<Pin[]> {
  const { chromium } = await import('@playwright/test')
  pinBrowser ??= chromium.launch({ headless: true })
  const context = await (await pinBrowser).newContext()
  const pins: Pin[] = []
  try {
    const page = await context.newPage()
    const bodies: Promise<string>[] = []
    page.on('response', (r) => {
      if (/json|javascript|text/.test(r.headers()['content-type'] ?? '')) bodies.push(r.text().catch(() => ''))
    })
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {})
    const pageTitle = (await page.title()).split('|')[0].trim()
    for (const t of [await page.content(), ...(await Promise.all(bodies))]) {
      for (const m of t.matchAll(/"locations":(\[[^\]]*\])/g)) {
        try {
          for (const l of JSON.parse(m[1]) as { title?: string; address?: string; latitude?: number }[]) {
            if (l.latitude === undefined) continue
            const pin = { title: (l.title ?? '').trim(), address: (l.address ?? '').trim(), page: url, pageTitle }
            if (!pins.some((q) => q.title === pin.title && q.address === pin.address)) pins.push(pin)
          }
        } catch {}
      }
    }
  } catch (err) {
    console.error('  pins failed', url, err instanceof Error ? err.message.split('\n')[0] : err)
  } finally {
    await context.close().catch(() => {})
  }
  return pins
}

/** Which place a pin is for: the one its title names, else the one its
 *  page is titled for. Named means the most words in common, and more
 *  than any other place has ("Rafaelis Palace" is not "Pizza Palace Cafe",
 *  "Haven Sushi & Grill" not "Sushi Fussion"). */
const PIN_PLAIN = new Set('the and cafe caffe café pizza sushi grill palace kosher glatt bakery market supermarket meats meat co inc llc ave york'.split(' '))
const pinWords = (t: string) => new Set(t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length >= 3))
function pinOwners(pin: Pin, places: Place[]): Place[] {
  const named = (t: string): Place[] => {
    const tw = pinWords(t)
    const scored = places.map((p) => {
      const shared = [...pinWords(p.name)].filter((w) => tw.has(w))
      return { p, n: shared.length, rare: shared.filter((w) => !PIN_PLAIN.has(w)).length }
    }).filter((x) => x.rare > 0).sort((a, b) => b.n - a.n)
    if (!scored.length) return []
    // A place the list gives twice (Bagels & Co, a line per branch) is one.
    const top = scored.filter((x) => x.n === scored[0].n)
    return top.every((x) => bare(x.p.name) === bare(top[0].p.name)) ? top.map((x) => x.p) : []
  }
  const byTitle = named(pin.title)
  return byTitle.length ? byTitle : named(pin.pageTitle)
}

type MapsPlace = { placeId: string; name: string; address: string; status: string; types: string[] }
/** The place a Google Maps link opens: Google's own place id
 *  ("query_place_id=ChIJ…"), its number ("?cid=…"), or a short link
 *  ("maps.app.goo.gl/…") that opens to a place page carrying that number.
 *  A Maps search with no place in it ("?query=<address>") opens none. */
async function mapsPlace(link: string): Promise<MapsPlace | null> {
  let to = link
  if (/maps\.app\.goo\.gl|goo\.gl\/maps/.test(to)) {
    const res = await realFetch(to, { redirect: 'manual', signal: AbortSignal.timeout(15_000) }).catch(() => null)
    to = res?.headers.get('location') ?? ''
  }
  const placeId = to.match(/query_place_id=([\w-]+)/)?.[1]
  const hex = to.match(/!1s0x[0-9a-f]+:0x([0-9a-f]+)/i)?.[1]
  const cid = to.match(/[?&]cid=(\d+)/)?.[1] ?? (hex ? BigInt(`0x${hex}`).toString() : undefined)
  if (!placeId && !cid) return null
  const url = `https://maps.googleapis.com/maps/api/place/details/json?${placeId ? `place_id=${placeId}` : `cid=${cid}`}&fields=place_id,name,formatted_address,business_status,types&key=${googleKey}`
  const data = (await (await fetch(url, { signal: AbortSignal.timeout(15_000) })).json()) as { result?: { place_id?: string; name?: string; formatted_address?: string; business_status?: string; types?: string[] } }
  const r = data.result
  return r?.place_id ? { placeId: r.place_id, name: r.name ?? '', address: r.formatted_address ?? '', status: r.business_status ?? '', types: r.types ?? [] } : null
}
const MAPS_LINK = /⟨(https?:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|goo\.gl\/maps|maps\.app\.goo\.gl)[^⟩]*)⟩/

/** Each place's own Google Maps link on the list page (Mekor's "Map"):
 *  the first one after the line that names it, before the line that
 *  names the next place. */
function mapsLinksOn(rows: string[], places: Place[]): Map<Place, string> {
  const out = new Map<Place, string>()
  const names = places.map((p) => bare(p.name)).filter((n) => n.length >= 4)
  for (const p of places) {
    const mine = bare(p.name)
    if (mine.length < 4) continue
    const at = rows.findIndex((r) => bare(r).includes(mine))
    if (at < 0) continue
    for (let i = at; i < Math.min(rows.length, at + 25); i++) {
      if (i > at && names.some((n) => n !== mine && !mine.includes(n) && bare(rows[i]).includes(n))) break
      const link = rows[i].slice(i === at ? rows[i].indexOf(p.name.slice(0, 4)) : 0).match(MAPS_LINK)?.[1]
      if (link) { out.set(p, link); break }
    }
  }
  return out
}

/** A page's html (or a PDF's words), plain first, then in a browser. */
async function get(url: string): Promise<{ html: string | null; text: string; finalUrl: string } | { failed: string }> {
  let why = ''
  try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(30_000) })
    const type = res.headers.get('content-type') ?? ''
    if (res.ok && (type.includes('pdf') || /\.pdf$/i.test(url))) {
      const { text } = await extractText(await getDocumentProxy(new Uint8Array(await res.arrayBuffer())), { mergePages: true })
      return { html: null, text: Array.isArray(text) ? text.join('\n') : text, finalUrl: res.url }
    }
    const html = await res.text()
    const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? ''
    if (res.ok && !isChallenge(title, html) && htmlToText(html).length > 600) return { html, text: htmlToText(html), finalUrl: res.url }
    why = res.ok ? 'too little text' : `answered ${res.status}`
  } catch (err) {
    why = err instanceof Error ? err.message : String(err)
  }
  if (!renderer.render) return { failed: why }
  const drawn = await renderer.render(url, () => {})
  return drawn ? { html: drawn.body, text: htmlToText(drawn.body), finalUrl: drawn.url } : { failed: why }
}

/** The page's words with every link written in beside its words, so the
 *  reader can say which belongs to a place. */
function linkedText(html: string, base: string): string {
  return htmlToText(
    html.replace(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi, (_, _q, href: string, inner: string) => {
      let to = ''
      try {
        to = new URL(href.replace(/&amp;/g, '&'), base).toString()
      } catch {}
      const keep = /^https?:/.test(to) && !/^#/.test(href) && to.split('#')[0] !== base.split('#')[0]
      return keep ? `${inner} ⟨${to}⟩` : inner
    }),
  )
}

async function ask<T>(system: string, user: string): Promise<T> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(180_000),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: { message?: { content?: string } }[] }
  if (!res.ok) throw new Error(`${res.status} ${body.error?.message ?? ''}`)
  return JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as T
}

const WHICH_LINK = `You are reading part of a kosher certification agency's list of the places it certifies. Links are written as ⟨url⟩ right after the words they're on.

Say which link belongs to the one place you're asked about: its own page on the agency's site, its letter or certificate of certification, or its own website. Only a link that sits with that place's entry, never one for the place before or after it, never the site's menus, a map search, a phone number or an email. If its entry has no such link, say null.

Answer as JSON: {"link": "<url>" or null, "kind": "agency page" | "certificate" | "website" | null}`

const ONWARD = `You are reading a kosher certification agency's page for one place. Links are written as ⟨url⟩ right after the words they're on.

Say which link is that place's own certificate or letter of certification (often a PDF), or else its own website. Never the site's menus, other places, a map search, a phone number or an email, and never a certificate for a different place. If there is none, say null.

Answer as JSON: {"link": "<url>" or null, "kind": "certificate" | "website" | null}`

const ADDRESS = `You are reading a web page or PDF about one place a kosher certification agency lists. Give that place's street address exactly as the page gives it, only from these words, never from what you know. If the page gives more than one location, give the one the agency's list means (its town, if given) or, if you can't tell, none. If it gives no street address, say "".

Answer as JSON: {"address": "", "city": "", "state": ""}`

const LOCATIONS = `You are reading a kosher certificate or letter of certification. Say every location it certifies for the one place you're asked about, each street address exactly as written, only from these words, never from what you know. Only locations it says are certified; never the agency's own address or the signer's. If it is for a different place, or gives no street address, say [].

Answer as JSON: {"locations": [{"address": "", "city": "", "state": ""}]}`

/** The locations a place's certificate certifies, found from its page on
 *  the agency's site. The certificate is the agency's own word on which
 *  branches it certifies, so it comes before the page's map. */
async function certificateBranches(name: string, page: string): Promise<{ link: string; addresses: string[] } | null> {
  const there = await get(page)
  if ('failed' in there || !there.html) return null
  const next = await ask<{ link?: string | null; kind?: string | null }>(ONWARD, `The place: ${name}\n\nIts page:\n${linkedText(there.html, there.finalUrl).slice(0, 30_000)}`).catch(() => ({}) as { link?: string | null; kind?: string | null })
  if (!next.link || next.kind !== 'certificate') return null
  const cert = await get(next.link)
  if ('failed' in cert) return null
  const read = await ask<{ locations?: { address?: string; city?: string; state?: string }[] }>(LOCATIONS, `The place: ${name}\n\n${cert.text.slice(0, 40_000)}`).catch(() => ({}) as { locations?: { address?: string; city?: string; state?: string }[] })
  const addresses = (read.locations ?? []).filter((l) => hasStreetNumber(l.address) && quoteOn(l.address, [cert.text], { min: 5 }) === 'on').map((l) => [l.address, l.city, l.state].filter(Boolean).join(', '))
  return { link: next.link, addresses }
}

/** One location as a street number and the street's first word, so a
 *  certificate's "85 Brighton Avenue" and a pin's "85 Brighton Ave" agree. */
// Queens' "72-02" and a pin's "7202" are one number.
const spot = (a: string) => {
  const m = a.toLowerCase().match(/^\s*(\d+)(?:-(\d+))?[a-z]?\s+(?:(?:n|s|e|w|north|south|east|west)\.?\s+)?([a-z0-9]+)/)
  return m ? `${m[1]}${m[2] ?? ''} ${m[3]}` : a.toLowerCase()
}

async function google(input: string): Promise<Found> {
  const url =
    `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(input)}` +
    `&inputtype=textquery&fields=place_id,name,formatted_address,business_status,types&key=${googleKey}`
  const data = (await (await fetch(url, { signal: AbortSignal.timeout(15_000) })).json()) as { status: string; candidates?: { name?: string; formatted_address?: string; business_status?: string; types?: string[] }[] }
  const c = data.candidates?.[0]
  return c ? { name: c.name ?? '', address: c.formatted_address ?? '', status: c.business_status ?? '', types: c.types ?? [] } : null
}

/** As kosherGoogle.mts: Google's place beside the list's words. */
function verdict(name: string, address: string, g: Found): string {
  if (!g) return 'Google couldn’t find it'
  const sameName = namesOverlap(g.name, name)
  const n = number(address)
  const closed = g.status === 'CLOSED_PERMANENTLY' ? ', permanently closed' : g.status === 'CLOSED_TEMPORARILY' ? ', temporarily closed' : ''
  if (sameName && n && number(g.address) === n) return `same place${closed}`
  if (sameName && n) return `same name, different address${closed}`
  if (sameName) return `same place by name${closed}`
  return `different name${n && number(g.address) === n ? ', same address' : ''}${closed}`
}

const root = path.resolve('trials', linksTrial)
mkdirSync(path.join(root, 'items'), { recursive: true })
const lists = JSON.parse(readFileSync(path.resolve('trials', readTrial, 'lists.json'), 'utf8')) as { agency: string; url: string }[]
const summary: Record<string, unknown>[] = []

for (const item of readdirOrEmpty(path.resolve('trials', readTrial, 'items'))) {
  const readFile = path.resolve('trials', readTrial, 'items', item, 'read-ours.json')
  const meta = JSON.parse(readFileSync(path.resolve('trials', readTrial, 'items', item, 'meta.json'), 'utf8')) as { shul: string; url: string }
  const places = (JSON.parse(readFileSync(readFile, 'utf8')).places ?? []) as Place[]
  if (only && item !== only) continue
  const all = places.filter((p) => !hasStreetNumber(p.address))
  const asked = spread(all, PER_LIST)
  console.log(`${meta.shul}: ${asked.length} of ${all.length} with no street number`)
  const lines: string[] = []
  const counts: Record<string, number> = {}
  const tally = (k: string) => (counts[k] = (counts[k] ?? 0) + 1)

  const listUrl = lists.find((l) => l.agency === meta.shul)?.url ?? meta.url
  let page = await get(listUrl)
  // A list that draws its places in the browser (OU's) has few of their
  // names in its plain page: draw it.
  const named = (t: string) => asked.filter((p) => bare(t).includes(bare(p.name).slice(0, 14))).length
  if (!('failed' in page) && page.html && asked.length && named(page.text) < asked.length / 2 && renderer.render) {
    const drawn = await renderer.render(listUrl, () => {})
    if (drawn && named(htmlToText(drawn.body)) > named(page.text)) page = { html: drawn.body, text: htmlToText(drawn.body), finalUrl: drawn.url }
  }
  const text = 'failed' in page || !page.html ? '' : linkedText(page.html, page.finalUrl)
  const rows = text.split('\n')
  if (!text && all.length) lines.push(`The list page couldn’t be read with its links: ${'failed' in page ? page.failed : 'a PDF has none'}`)

  // Every place's own Google Maps link, street number or not: it names
  // Google's place outright, for the match step to check and take.
  const mapsLinks = mapsLinksOn(rows, places)
  const mapsFound: Record<string, { link: string; place: MapsPlace | null }> = {}
  const mapsLines: string[] = []
  for (const [p, link] of mapsLinks) {
    const g = await mapsPlace(link).catch(() => null)
    mapsFound[p.name] = { link, place: g }
    tally(g ? 'Google Maps link → Google’s place' : 'Google Maps link → no place in it')
    mapsLines.push(`${p.name} (${[p.address, p.city, p.state].filter(Boolean).join(', ') || 'no address'}) — its Google Maps link: ${link}\n   Google’s place there: ${g ? `${g.name}, ${g.address}` : 'none (a search, not a place)'}`)
  }
  if (mapsLinks.size) console.log(`  Google Maps links for ${mapsLinks.size} of ${places.length}`)
  if (!all.length && !mapsLinks.size) continue

  // Every page the list links on its own site, for the maps they draw.
  const listHost = (() => { try { return new URL(listUrl).hostname.replace(/^www\./, '') } catch { return '' } })()
  const ownPages = [...new Set([...text.matchAll(/⟨(https?:[^⟩]+)⟩/g)].map((m) => m[1].split('#')[0]))].filter((u) => {
    try { const x = new URL(u); return x.hostname.replace(/^www\./, '') === listHost && x.pathname.length > 1 && !/\.(pdf|jpe?g|png)$/i.test(x.pathname) } catch { return false }
  }).slice(0, asked.length ? 60 : 0)
  const pinsFor = new Map<Place, Pin[]>()
  for (const u of ownPages) {
    for (const pin of await pinsOf(u)) {
      for (const owner of pinOwners(pin, asked)) pinsFor.set(owner, [...(pinsFor.get(owner) ?? []), pin])
    }
  }
  if (ownPages.length) console.log(`  read the maps on ${ownPages.length} of its pages: pins for ${pinsFor.size}`)

  for (const p of asked) {
    const was = [p.address, p.city, p.state].filter(Boolean).join(', ') || TOWN[item] || ''
    const before = await google([p.name, was].filter(Boolean).join(', ')).catch(() => null)
    const head = `${p.name} (${was || 'no address'}) — before: ${before ? `${before.name}, ${before.address}` : '—'} → ${verdict(p.name, p.address ?? '', before)}`
    const pins = pinsFor.get(p) ?? []
    if (pins.length) {
      const kept = pins.filter((q) => hasStreetNumber(q.address))
      const left = pins.filter((q) => !kept.includes(q)).map((q) => `${q.title || 'untitled'}: ${q.address || 'no address'}`)
      if (kept.length) {
        // The certificate first: the map is whatever the site's owner put on it.
        let cert: { link: string; addresses: string[] } | null = null
        for (const page of [...new Set(kept.map((q) => q.page))]) if (!cert?.addresses.length) cert = await certificateBranches(p.name, page).catch(() => null)
        const fromCert = !!cert?.addresses.length
        const branches = fromCert ? cert!.addresses : kept.map((q) => q.address)
        const onMap = new Set(kept.map((q) => spot(q.address)))
        const onCert = new Set((cert?.addresses ?? []).map(spot))
        const mapOnly = fromCert ? kept.filter((q) => !onCert.has(spot(q.address))).map((q) => q.address) : []
        const certOnly = fromCert ? cert!.addresses.filter((a) => !onMap.has(spot(a))) : []
        tally(`${fromCert ? 'certificate' : 'map pins'} → ${branches.length > 1 ? 'branches' : 'one place'}${mapOnly.length || certOnly.length ? ', the map disagrees' : ''}`)
        const afters: string[] = []
        for (const at of branches) {
          const a = await google(`${p.name}, ${at}`).catch(() => null)
          afters.push(`${at} → ${a ? `${a.name}, ${a.address}` : '—'} → ${verdict(p.name, at, a)}`)
        }
        const disagree = [mapOnly.length ? `on the map, not the certificate: ${mapOnly.join(' | ')}` : '', certOnly.length ? `on the certificate, not the map: ${certOnly.join(' | ')}` : ''].filter(Boolean)
        lines.push(
          `${head}\n${fromCert ? `   certificate: ${cert!.link}\n` : ''}   map pins: ${[...new Set(kept.map((q) => q.page))].join(' ')}\n   branches there: ${branches.join(' | ')}` +
            `${disagree.length ? `\n   [check: ${disagree.join('; ')}]` : ''}${left.length ? `\n   pins left out: ${left.join('; ')}` : ''}\n${afters.map((a) => `   after: ${a}`).join('\n')}`,
        )
        continue
      }
    }
    const key = bare(p.name).slice(0, 14)
    const at = key.length >= 3 ? rows.findIndex((r) => bare(r).includes(key)) : -1
    const near = at < 0 ? '' : rows.slice(Math.max(0, at - 2), at + 10).join('\n')
    if (!near.includes('⟨')) {
      tally(at < 0 ? 'not found on the page' : 'no link beside it')
      lines.push(`${head}\n   no link: ${at < 0 ? 'its name isn’t on the page as read' : 'nothing linked beside it'}`)
      continue
    }
    let link: { link?: string | null; kind?: string | null } = {}
    try {
      link = await ask(WHICH_LINK, `The place: ${p.name}\n\nThe list, around it:\n${near}`)
    } catch (err) {
      lines.push(`${head}\n   which link failed: ${err instanceof Error ? err.message : err}`)
      continue
    }
    if (!link.link) {
      tally('no link of its own')
      lines.push(`${head}\n   no link of its own beside it`)
      continue
    }
    const there = await get(link.link)
    if ('failed' in there) {
      tally('its link failed')
      lines.push(`${head}\n   ${link.kind}: ${link.link} — couldn’t read it: ${there.failed}`)
      continue
    }
    // An address stands only when it is on the page it was read from
    // (quoteCheck.ts): never one the AI knows the place by.
    const readAt = (t: string) =>
      ask<{ address?: string; city?: string; state?: string }>(ADDRESS, `The place: ${p.name}${was ? ` (the list says: ${was})` : ''}\n\n${t.slice(0, 40_000)}`)
        .then((a) => (a.address && quoteOn(a.address, [t], { min: 5 }) !== 'on' ? {} : a))
        .catch(() => ({}) as { address?: string; city?: string; state?: string })
    let read = await readAt(there.text)
    // The agency's own page for a place often has no address but links its
    // certificate (VKM's PDF) or its website (Keystone-K's, in a closed
    // fold): follow that one more link.
    if (!hasStreetNumber(read.address) && link.kind === 'agency page' && there.html) {
      const next = await ask<{ link?: string | null; kind?: string | null }>(ONWARD, `The place: ${p.name}\n\nIts page:\n${linkedText(there.html, there.finalUrl).slice(0, 30_000)}`).catch(() => ({}) as { link?: string | null; kind?: string | null })
      const onward = next.link && next.link !== link.link ? await get(next.link) : null
      if (onward && !('failed' in onward)) {
        const again = await readAt(onward.text)
        if (hasStreetNumber(again.address)) {
          read = again
          link = { link: `${link.link} → ${next.link}`, kind: `${link.kind} → ${next.kind}` }
        }
      }
    }
    const now = [read.address, read.city, read.state].filter(Boolean).join(', ')
    if (!hasStreetNumber(read.address)) {
      tally('no address on its page')
      lines.push(`${head}\n   ${link.kind}: ${link.link} — no street address there${now ? ` (only “${now}”)` : ''}`)
      continue
    }
    const after = await google(`${p.name}, ${now}`).catch(() => null)
    const v = verdict(p.name, read.address ?? '', after)
    tally(`address found → ${v.split(',')[0]}`)
    lines.push(`${head}\n   ${link.kind}: ${link.link}\n   address there: ${now}\n   after: ${after ? `${after.name}, ${after.address}` : '—'} → ${v}`)
  }

  const dir = path.join(root, 'items', item)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: [...lines, ...mapsLines] }, null, 1))
  if (mapsLinks.size) writeFileSync(path.join(dir, 'maps-links.json'), JSON.stringify(mapsFound, null, 1))
  writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: `${meta.shul}: ${asked.length} of ${all.length} with no street number${mapsLinks.size ? `; Google Maps links for ${mapsLinks.size} of ${places.length}` : ''}`, url: meta.url }, null, 1))
  const shot = path.resolve('trials', readTrial, 'items', item, 'shot.jpg')
  if (existsSync(shot)) writeFileSync(path.join(dir, 'shot.jpg'), readFileSync(shot))
  console.log(' ', counts)
  summary.push({ list: meta.shul, asked: asked.length, of: all.length, ...counts })
}
// With --only, the other lists' rows stay as an earlier run (copied in) left them.
const kept = only && existsSync(path.join(root, 'summary.json')) ? (JSON.parse(readFileSync(path.join(root, 'summary.json'), 'utf8')) as Record<string, unknown>[]).filter((r) => !summary.some((x) => x.list === r.list)) : []
writeFileSync(path.join(root, 'summary.json'), JSON.stringify([...kept, ...summary], null, 1))
await renderer.close?.()
await (await (pinBrowser as Promise<import('@playwright/test').Browser> | null))?.close().catch(() => {})
process.exit(0)

function readdirOrEmpty(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).sort() : []
}
