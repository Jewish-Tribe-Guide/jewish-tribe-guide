// Philly's shuls as proposals, a dry run (Dec 23; the user: "Yes, run
// it"). For every Philly shul with a website: the pages the times watch
// would read (its own search, the one finder), each read by today's
// reader against the listing as it is on the live site, and what that
// read would propose: the lines that differ from the listing, and the
// note an admin would see. Nothing is filed.
//
//   npx tsx scripts/trial/phillyProposals.mts [trial-name] [--only <part of a shul's name>]
//
// A page is read twice over, the second time knowing what the shul's
// other pages gave (which page speaks for the usual weekdays and
// Shabbos, as the live watch knows from its earlier nights); the AI is
// asked once, its answers kept between the two (readingMemo).
//
// Reads the live database with the read-only key (anything but a read
// sent there is refused before it leaves), the shuls' public sites, and
// asks the AI. Writes trials/<name>/proposals.json and proposals.txt,
// which git ignores.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const url = process.env.PROD_SUPABASE_URL
const key = process.env.PROD_SUPABASE_READ_KEY
const apiKey = process.env.OPENAI_API_KEY
if (!url || !key || !apiKey) {
  console.error('Needs PROD_SUPABASE_URL, PROD_SUPABASE_READ_KEY and OPENAI_API_KEY.')
  process.exit(1)
}
const used = { calls: 0, in: 0, out: 0 }
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (target.startsWith(url) && method !== 'GET' && method !== 'HEAD') throw new Error(`Trial: refused ${method} ${target}`)
  const res = await realFetch(input, init)
  if (target.includes('api.openai.com')) {
    const usage = ((await res.clone().json().catch(() => null)) as { usage?: { prompt_tokens?: number; completion_tokens?: number } } | null)?.usage
    used.calls++
    used.in += usage?.prompt_tokens ?? 0
    used.out += usage?.completion_tokens ?? 0
  }
  return res
}) as typeof fetch
process.env.NEXT_PUBLIC_SUPABASE_URL = url
process.env.SUPABASE_SERVICE_ROLE_KEY = key

const { readLiveWithReadKey } = await import('../liveReadKey.mjs')
readLiveWithReadKey()
const { hoursJobPlaces, searchHoursPages, websiteOf } = await import('../../src/lib/hoursJobRun')
const { pageReadsFor } = await import('../../src/lib/listingPageWatch')
const { readListingPage, readPageFor } = await import('../../src/lib/listingPageRun')
const { readingMemo } = await import('../../src/lib/readingMemo')
const { readCommunity } = await import('../../src/lib/communityStore')
const { pageRenderer } = await import('../../src/lib/renderPage')

const COMMUNITY = 'philly'
/** The most pages of a shul read. */
const READ = 6
const args = process.argv.slice(2)
const onlyAt = args.indexOf('--only')
const only = onlyAt >= 0 ? args[onlyAt + 1].toLowerCase() : null
const name = args.find((a, i) => !a.startsWith('--') && i !== onlyAt + 1) ?? '2026-12-23-philly-proposals'
const dir = path.resolve('trials', name)
mkdirSync(dir, { recursive: true })

const community = await readCommunity(COMMUNITY)
const where = { timezone: community.timezone, mapCenter: community.mapCenter }
const { categories, places } = await hoursJobPlaces(COMMUNITY, 'times')
const { render, close } = pageRenderer()
const late = <T,>(work: Promise<T>, ms: number): Promise<T | null> => Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), ms))])

type Page = { url: string; read: string[]; proposed: string[]; note: string | null; failed?: string }
const out: { shul: string; website: string | null; pages: Page[] }[] = []
const lines: string[] = []
const say = (l: string) => { console.log(l); lines.push(l) }

for (const p of places) {
  if (only && !p.name.toLowerCase().includes(only)) continue
  const category = categories.find((c) => c.id === p.category)
  const reads = category && pageReadsFor(category)
  const website = websiteOf(p)
  say(`\n## ${p.name}${website ? `  (${website})` : ''}`)
  if (!category || !reads || reads.kind !== 'times') { say('  no times field on its page'); continue }
  if (!website) { say('  no website on the listing'); out.push({ shul: p.name, website: null, pages: [] }); continue }
  const found = await late(searchHoursPages(website, where.timezone, {}, 'times').catch((e) => ({ error: String(e) })), 150_000)
  if (!found || 'error' in found) { say(`  its site couldn’t be searched${found ? `: ${found.error}` : ' in time'}`); out.push({ shul: p.name, website, pages: [] }); continue }
  const urls = found.found.slice(0, READ).map((f) => f.url)
  if (!urls.length) say('  no page with times found')
  // First with no word of the other pages, to learn what each gives.
  const first = [] as { url: string; source: Awaited<ReturnType<typeof readListingPage>>; memo: ReturnType<typeof readingMemo>; reading: Awaited<ReturnType<typeof readPageFor>> | null; now: number; failed?: string }[]
  for (const u of urls) {
    const now = Date.now()
    const memo = readingMemo({})
    try {
      const source = await late(readListingPage(u, { timezone: where.timezone, now, pictures: true, render }), 90_000)
      if (!source) { first.push({ url: u, source: null, memo, reading: null, now, failed: 'couldn’t fetch' }); continue }
      const reading = await late(readPageFor(p, category, reads, source, { apiKey, communityName: community.name, where, now, watchUrl: u, memo, others: async () => places }), 420_000)
      first.push({ url: u, source, memo, reading, now, ...(reading ? {} : { failed: 'the read took too long' }) })
    } catch (err) {
      first.push({ url: u, source: null, memo, reading: null, now, failed: err instanceof Error ? err.message : String(err) })
    }
  }
  // Then knowing the others, as the watch does once each has been read.
  const pages: Page[] = []
  for (const f of first) {
    if (!f.source || !f.reading) { pages.push({ url: f.url, read: [], proposed: [], note: null, failed: f.failed ?? 'not read' }); continue }
    const rest = first.filter((o) => o !== f && o.reading)
    let reading = f.reading
    try {
      const again = await late(readPageFor(p, category, reads, f.source, { apiKey, communityName: community.name, where, now: f.now, watchUrl: f.url, memo: f.memo, others: async () => places, otherReads: rest.flatMap((o) => o.reading!.shulReads ?? []), otherPages: rest.map((o) => ({ url: o.url, parts: o.reading!.parts ?? [] })) }), 420_000)
      if (again) reading = again
    } catch {
      // Its first reading stands.
    }
    pages.push({ url: f.url, read: reading.read, proposed: reading.proposal?.lines ?? [], note: reading.note ?? null })
  }
  for (const pg of pages) {
    say(`  ${pg.url}`)
    if (pg.failed) { say(`      ${pg.failed}`); continue }
    say(`      read ${pg.read.length} lines; would propose ${pg.proposed.length}${pg.read.length && !pg.proposed.length ? ' (agrees with the listing)' : ''}`)
    for (const l of pg.proposed) say(`      + ${l}`)
    if (pg.note) say(`      note: ${pg.note}`)
  }
  out.push({ shul: p.name, website, pages })
  writeFileSync(path.join(dir, 'proposals.json'), JSON.stringify(out, null, 1))
  writeFileSync(path.join(dir, 'proposals.txt'), lines.join('\n'))
}
await Promise.race([close(), new Promise((r) => setTimeout(r, 5000))])
const all = out.flatMap((s) => s.pages)
say(`\n${out.length} shuls; ${out.filter((s) => s.pages.some((pg) => pg.read.length)).length} gave times; ${all.length} pages read, ${all.filter((pg) => pg.proposed.length).length} with something to propose, ${all.reduce((n, pg) => n + pg.proposed.length, 0)} lines proposed in all; ${all.filter((pg) => pg.note).length} pages with a note.`)
say(`AI: ${used.calls} requests, ${used.in} tokens in, ${used.out} out`)
writeFileSync(path.join(dir, 'proposals.txt'), lines.join('\n'))
process.exit(0)
