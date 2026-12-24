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

const { pageRenderer } = await import('../../src/lib/renderPage')
const { samePage } = await import('../../src/lib/schedulePages')
const { findPages } = await import('./finder')

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/find.mts <trial-name>')
  process.exit(1)
}
const root = path.resolve('trials', name)
const items: { id: string; listingId: string; shul: string; url: string }[] = JSON.parse(readFileSync(path.join(root, 'items.json'), 'utf8'))
const marks: Record<string, { lines?: Record<string, string>; noTimes?: boolean; unseen?: boolean }> = JSON.parse(readFileSync(path.join(root, 'marks.json'), 'utf8'))

/** How many candidates a shul's watch would read. */
const KEEP = 6

const { render, close } = pageRenderer()

const byShul = new Map<string, typeof items>()
for (const it of items) byShul.set(it.listingId, [...(byShul.get(it.listingId) ?? []), it])

const results: (import('./finder').Found & { key: { url: string; right: number; seen: boolean }[] })[] = []
for (const its of byShul.values()) {
  const meta = JSON.parse(readFileSync(path.join(root, 'items', its[0].id, 'meta.json'), 'utf8'))
  const website = meta.listing.website ?? meta.listing.details?.website
  const found = await findPages(its[0].shul, website, render)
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
