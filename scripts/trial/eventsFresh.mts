// The events watch on a city it has never read (Dec 23; the user:
// "I'd rather do events first"). For each site: the links on its home
// page that speak of events or a calendar are found by code, and the
// home page and the best two are read as the live watch reads a source
// (readEventsSource: a calendar feed, the page's own event data, or a
// page of words drawn in a browser and read by the AI). What the watch
// would keep (eventsToKeep, the next 60 days, nothing weekly) is printed.
//
//   npx tsx scripts/trial/eventsFresh.mts <trial-name> <timezone> <url> [<url> …]
//
// Public pages; asks the AI once for each page of words. No database.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { existsSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [name, timezone, ...sites] = process.argv.slice(2)
const apiKey = process.env.OPENAI_API_KEY
if (!name || !timezone || !sites.length || !apiKey) {
  console.error('Usage: npx tsx scripts/trial/eventsFresh.mts <trial-name> <timezone> <url> [<url> …]; needs OPENAI_API_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { readEventsSource } = await import('../../src/lib/eventsRun')
const { eventsToKeep } = await import('../../src/lib/eventsWatch')
const { readEventsPage, pageTextEntries } = await import('../../src/lib/eventsPageReader')
const { hoursLinks } = await import('../../src/lib/hoursPages')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { dayInTimezone } = await import('../../src/lib/isoDay')

const today = dayInTimezone(timezone, Date.now())
const EVENT_WORDS = [[/\b(events?|calendar|upcoming|happenings|what’?'?s on|programs?)\b/, 1]] as const
const late = <T,>(work: Promise<T>, ms: number): Promise<T | null> => Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), ms))])
const out: unknown[] = []
const renderer = pageRenderer()
for (const site of sites) {
  console.log(`\n## ${site}`)
  let pages = [site]
  try {
    const html = await (await fetch(site, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(20_000) })).text()
    pages = [site, ...hoursLinks(html, site, EVENT_WORDS).map((l) => l.url).filter((u) => u !== site).slice(0, 2)]
  } catch { /* the home page alone, drawn */ }
  let best: { page: string; kind: string; events: { date: string; time: string | null; title: string }[] } | null = null
  for (const page of pages) {
    const read = await late(readEventsSource(page, { timezone, today, render: renderer.render }).catch((e) => ({ ok: false as const, error: String(e) })), 120_000)
    if (!read || !read.ok) { console.log(`  ${page}: ${read ? read.error : 'took too long'}`); continue }
    let entries = read.entries
    let kind: string = read.kind ?? 'nothing by code'
    if (read.text) {
      entries = pageTextEntries(await readEventsPage(read.text, { title: read.title, apiKey }).catch(() => []), today)
      kind = 'words, read by the AI'
    }
    const keep = eventsToKeep(entries, today)
    console.log(`  ${page}: ${kind}; ${entries.length} read, ${keep.length} kept`)
    if (!best || keep.length > best.events.length) best = { page, kind, events: keep.map((e) => ({ date: e.date, time: e.time, title: e.title })) }
  }
  for (const e of best?.events.slice(0, 12) ?? []) console.log(`      ${e.date} ${e.time ?? 'all day'} | ${e.title.slice(0, 90)}`)
  if ((best?.events.length ?? 0) > 12) console.log(`      … and ${best!.events.length - 12} more`)
  out.push({ site, best })
}
await Promise.race([renderer.close(), new Promise((r) => setTimeout(r, 5000))])
const dir = path.resolve('trials', name)
mkdirSync(dir, { recursive: true })
writeFileSync(path.join(dir, 'events.json'), JSON.stringify(out, null, 1))
process.exit(0)
