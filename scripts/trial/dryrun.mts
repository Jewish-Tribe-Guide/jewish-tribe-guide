// The one-finder dry run (Dec 20): for every Philly shul and mikvah, the
// pages the live watch reads today beside what today's search finds now
// and what the new finder (finder.ts) finds, and how long each takes.
//
//   npx tsx scripts/trial/dryrun.mts [trial-name]
//
// Reads the live database with the read-only key (every write refused
// before it leaves), then the places' public sites. No AI. Writes
// trials/<name>/dryrun.json, which git ignores.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const url = process.env.PROD_SUPABASE_URL
const key = process.env.PROD_SUPABASE_READ_KEY
if (!url || !key) {
  console.error('Needs PROD_SUPABASE_URL and PROD_SUPABASE_READ_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (target.startsWith(url) && method !== 'GET' && method !== 'HEAD') throw new Error(`Trial: refused ${method} ${target}`)
  return realFetch(input, init)
}) as typeof fetch
process.env.NEXT_PUBLIC_SUPABASE_URL = url
process.env.SUPABASE_SERVICE_ROLE_KEY = key

const { readLiveWithReadKey } = await import('../liveReadKey.mjs')
readLiveWithReadKey()
const { hoursJobPlaces, searchHoursPages, websiteOf } = await import('../../src/lib/hoursJobRun')
const { looksLikeHours, timesPagesToRead, HOURS_FOUND_CREATOR, isHoursOff } = await import('../../src/lib/hoursJob')
const { isListingPageWatch } = await import('../../src/lib/listingPageWatch')
const { listWatches } = await import('../../src/lib/watchStore')
const { readListingPage } = await import('../../src/lib/listingPageRun')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { MIKVAH_LINK_WORDS, SHUL_LINK_WORDS } = await import('../../src/lib/schedulePages')
const { findPages } = await import('./finder')
const { fewAtATime } = await import('../../src/lib/fewAtATime')

const COMMUNITY = 'philly'
const TIMEZONE = 'America/New_York'
/** The finder's best candidates read, as the mikvah trial did. */
const READ = 6
const name = process.argv[2] ?? `${new Date().toISOString().slice(0, 10)}-one-finder-dryrun`
const dir = path.resolve('trials', name)
mkdirSync(dir, { recursive: true })

const { render, close } = pageRenderer()
const { watches } = await listWatches(COMMUNITY)

type Row = {
  job: 'hours' | 'times'
  place: string
  website: string | null
  off: boolean
  watched: { url: string; found: boolean; error: string | null }[]
  today: { pages: string[]; error: string | null; ms: number }
  finder: { pages: string[]; candidates: string[]; drawn: boolean; home: string | null; ms: number }
}
const rows: Row[] = []

for (const job of ['times', 'hours'] as const) {
  const { places } = await hoursJobPlaces(COMMUNITY, job)
  console.log(`\n${job === 'times' ? 'Shuls' : 'Mikvahs'}: ${places.length}`)
  const done = await fewAtATime(places, 3, async (p) => {
    const website = websiteOf(p)
    const watched = watches
      .filter((w) => w.resourceId === p.id && isListingPageWatch(w))
      .map((w) => ({ url: w.url, found: w.createdBy === HOURS_FOUND_CREATOR, error: w.lastError ?? null }))
    const off = watches.some((w) => w.resourceId === p.id && isHoursOff(w))
    const row: Row = { job, place: p.name, website, off, watched, today: { pages: [], error: null, ms: 0 }, finder: { pages: [], candidates: [], drawn: false, home: null, ms: 0 } }
    if (!website) return row
    // The new finder first (Dec 20): Leyv Ha-Ir's site answered 429 to
    // whichever came second.
    let t = Date.now()
    const found = await findPages(p.name, website, render, job === 'times' ? SHUL_LINK_WORDS : MIKVAH_LINK_WORDS).catch(() => null)
    const candidates = (found?.candidates ?? []).slice(0, READ).map((c) => c.url)
    const sources = await fewAtATime(candidates, 3, (u) => readListingPage(u, { timezone: TIMEZONE, pictures: job === 'times', render }).catch(() => null))
    const keep = job === 'times' ? timesPagesToRead(sources) : sources.map((s) => !!s && looksLikeHours(s))
    row.finder = { pages: candidates.filter((_, i) => keep[i]), candidates, drawn: !!found?.drawn, home: found?.home ?? null, ms: Date.now() - t }
    t = Date.now()
    const got = await searchHoursPages(website, TIMEZONE, {}, job).catch((e) => ({ error: String(e) }))
    row.today = { pages: 'error' in got ? [] : got.found.map((f) => f.url), error: 'error' in got ? got.error : null, ms: Date.now() - t }
    console.log(`  ${p.name}: watched ${watched.length}, today ${row.today.pages.length} (${(row.today.ms / 1000).toFixed(0)}s), finder ${row.finder.pages.length} (${(row.finder.ms / 1000).toFixed(0)}s)`)
    return row
  })
  rows.push(...done)
}
await close()
writeFileSync(path.join(dir, 'dryrun.json'), JSON.stringify(rows, null, 1))
console.log(`\nWrote trials/${name}/dryrun.json`)
