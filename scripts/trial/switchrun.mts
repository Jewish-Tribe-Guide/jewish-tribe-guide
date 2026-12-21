// The switch's dry run (Dec 21): for every Philly shul and mikvah, the
// pages live watches today (what the old search found) beside what the
// live search finds now that it uses the one finder, whether the browser
// drew the site, how long it took, and whether tonight's run would search
// it at all (searchDue).
//
//   npx tsx scripts/trial/switchrun.mts [trial-name]
//
// Reads the live database with the read-only key (every write refused
// before it leaves), then the places' public sites. No AI. Writes
// trials/<name>/switch.json, which git ignores.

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
const { HOURS_FOUND_CREATOR, isHoursOff, searchDue } = await import('../../src/lib/hoursJob')
const { isListingPageWatch } = await import('../../src/lib/listingPageWatch')
const { listWatches } = await import('../../src/lib/watchStore')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { fewAtATime } = await import('../../src/lib/fewAtATime')

const COMMUNITY = 'philly'
const TIMEZONE = 'America/New_York'
const name = process.argv[2] ?? `${new Date().toISOString().slice(0, 10)}-switch`
const dir = path.resolve('trials', name)
mkdirSync(dir, { recursive: true })

const own = pageRenderer()
let drawn = 0
const render: typeof own.render = own.render
  ? async (u, trouble) => {
      const got = await own.render!(u, trouble)
      if (got) drawn++
      return got
    }
  : null
console.log(render ? 'Browser: started' : 'Browser: none (MENU_RENDER=off?)')
const { watches } = await listWatches(COMMUNITY)

type Row = {
  job: 'hours' | 'times'
  place: string
  website: string | null
  off: boolean
  due: string | null
  live: string[]
  now: { pages: string[]; links: (string | null)[]; error: string | null; drawn: number; ms: number }
}
const rows: Row[] = []
for (const job of ['times', 'hours'] as const) {
  const { places } = await hoursJobPlaces(COMMUNITY, job)
  console.log(`\n${job === 'times' ? 'Shuls' : 'Mikvahs'}: ${places.length}`)
  // One at a time, so each place's browser count is its own.
  const done = await fewAtATime(places, 1, async (p) => {
    const website = websiteOf(p)
    const live = watches.filter((w) => w.resourceId === p.id && isListingPageWatch(w) && w.createdBy === HOURS_FOUND_CREATOR && w.active).map((w) => w.url)
    const off = watches.some((w) => w.resourceId === p.id && isHoursOff(w))
    const row: Row = { job, place: p.name, website, off, due: searchDue({ id: p.id, website }, job, watches), live, now: { pages: [], links: [], error: null, drawn: 0, ms: 0 } }
    if (!website) return row
    const before = drawn
    const t = Date.now()
    const got = await searchHoursPages(website, TIMEZONE, { render }, job).catch((e) => ({ error: String(e) }))
    row.now = { pages: 'error' in got ? [] : got.found.map((f) => f.url), links: 'error' in got ? [] : got.found.map((f) => f.link), error: 'error' in got ? got.error : null, drawn: drawn - before, ms: Date.now() - t }
    console.log(`  ${p.name}: live ${live.length}, now ${row.now.pages.length}${row.now.error ? ` (${row.now.error})` : ''}, drawn ${row.now.drawn}, ${(row.now.ms / 1000).toFixed(0)}s`)
    return row
  })
  rows.push(...done)
}
await own.close()
writeFileSync(path.join(dir, 'switch.json'), JSON.stringify(rows, null, 1))
console.log(`\nWrote trials/${name}/switch.json; the browser drew ${drawn} page(s)`)
