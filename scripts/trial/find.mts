// Step 4 of the watches plan (Dec 18): can a watch find a shul's schedule
// pages from its website alone? For every shul in a trial, start from the
// website on its listing, rank its home page's links (scheduleLinks, and
// a step further on the best few), and score the pages found against the
// trial's answer key: the pages admins pointed watches at, and which of
// them gave times the judge marked right.
//
//   npx tsx scripts/trial/find.mts <trial-name>
//
// Reads the shuls' public sites only (a browser for a page that draws its
// links); no AI, no database. Writes trials/<name>/find.json.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const db = process.env.NEXT_PUBLIC_SUPABASE_URL
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if ((db && target.startsWith(db)) || target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { publicFetch, MENU_FETCH_HEADERS } = await import('../../src/lib/menuReader')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { scheduleLinks, samePage } = await import('../../src/lib/schedulePages')
type ScheduleLink = import('../../src/lib/schedulePages').ScheduleLink

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/find.mts <trial-name>')
  process.exit(1)
}
const root = path.resolve('trials', name)
const items: { id: string; listingId: string; shul: string; url: string }[] = JSON.parse(readFileSync(path.join(root, 'items.json'), 'utf8'))
const marks: Record<string, { lines?: Record<string, string>; noTimes?: boolean; unseen?: boolean }> = JSON.parse(readFileSync(path.join(root, 'marks.json'), 'utf8'))

/** How many of the home page's best links are opened for theirs. */
const DEEPER = 3
/** How many candidates a shul's watch would read. */
const KEEP = 6

const { render, close } = pageRenderer()

/** A page's HTML and where it ended up: a plain fetch, else drawn in a
 *  browser when the fetch fails or the page has hardly any links. */
async function load(url: string): Promise<{ url: string; html: string; drawn: boolean } | null> {
  let got: { url: string; html: string } | null = null
  // Where the address lands: a moved site's old address can refuse a
  // browser that its new one lets in (Sons of Israel's).
  let landed = url
  try {
    const res = await publicFetch(url, { headers: MENU_FETCH_HEADERS, signal: AbortSignal.timeout(15_000) })
    landed = res.url || url
    if (res.ok) got = { url: landed, html: await res.text() }
  } catch {}
  if (got && (got.html.match(/<a\b/gi)?.length ?? 0) >= 8) return { ...got, drawn: false }
  const drawn = render ? await render(landed) : null
  if (drawn) return { url: drawn.url, html: drawn.body, drawn: true }
  return got ? { ...got, drawn: false } : null
}

type Found = { shul: string; website: string; home: string | null; drawn: boolean; candidates: ScheduleLink[] }

async function find(shul: string, website: string): Promise<Found> {
  const home = await load(website)
  if (!home) return { shul, website, home: null, drawn: false, candidates: [] }
  const all = new Map<string, ScheduleLink>()
  const add = (l: ScheduleLink) => {
    const same = [...all.keys()].find((k) => samePage(k, l.url))
    if (!same) all.set(l.url, l)
    else if (all.get(same)!.score < l.score) all.set(same, { ...l, url: same })
  }
  // The home page itself first: it is often the schedule.
  add({ url: home.url, text: '(home page)', score: 6 })
  const first = scheduleLinks(home.html, home.url)
  first.forEach(add)
  for (const l of first.slice(0, DEEPER)) {
    const page = await load(l.url)
    if (page) scheduleLinks(page.html, page.url).forEach((d) => add({ ...d, text: `${l.text} › ${d.text}`, score: d.score * 0.8 }))
  }
  const candidates = [...all.values()].sort((a, b) => b.score - a.score)
  return { shul, website, home: home.url, drawn: home.drawn, candidates }
}

const byShul = new Map<string, typeof items>()
for (const it of items) byShul.set(it.listingId, [...(byShul.get(it.listingId) ?? []), it])

const results: (Found & { key: { url: string; right: number; seen: boolean }[] })[] = []
for (const its of byShul.values()) {
  const meta = JSON.parse(readFileSync(path.join(root, 'items', its[0].id, 'meta.json'), 'utf8'))
  const website = meta.listing.website ?? meta.listing.details?.website
  const found = await find(its[0].shul, website)
  const key = its.map((it) => {
    const m = marks[it.id] ?? {}
    return { url: it.url, right: Object.values(m.lines ?? {}).filter((v) => v === 'right').length, seen: !m.unseen }
  })
  results.push({ ...found, key })
  console.log(`\n${found.shul}  (${website}${found.drawn ? ', drawn' : ''})`)
  if (!found.home) console.log('  couldn’t open the website')
  found.candidates.slice(0, KEEP).forEach((c, i) => console.log(`  ${i + 1}. ${c.url}  “${c.text}” ${c.score.toFixed(1)}`))
  for (const k of key) {
    const rank = found.candidates.findIndex((c) => samePage(c.url, k.url)) + 1
    const what = k.right ? `${k.right} right` : k.seen ? 'no right times' : 'not judged (couldn’t see)'
    console.log(`  key: ${k.url} (${what}) → ${rank ? (rank <= KEEP ? `found, #${rank}` : `found low, #${rank}`) : 'NOT FOUND'}`)
  }
}
await close()

// The score: of the pages that gave right times, how many are in a
// shul's first KEEP candidates.
const good = results.flatMap((r) => r.key.filter((k) => k.right > 0).map((k) => r.candidates.findIndex((c) => samePage(c.url, k.url)) + 1))
const shulsWithGood = results.filter((r) => r.key.some((k) => k.right > 0))
const shulsCovered = shulsWithGood.filter((r) => r.key.some((k) => k.right > 0 && r.candidates.slice(0, KEEP).some((c) => samePage(c.url, k.url))))
console.log(`\nPages that gave right times: ${good.filter((n) => n && n <= KEEP).length} of ${good.length} in the first ${KEEP}; ${good.filter((n) => n > KEEP).length} lower; ${good.filter((n) => !n).length} not found`)
console.log(`Shuls with at least one such page found: ${shulsCovered.length} of ${shulsWithGood.length}`)
writeFileSync(path.join(root, 'find.json'), JSON.stringify(results, null, 1))
