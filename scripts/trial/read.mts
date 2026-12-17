// A watch trial's second step: run the reader on every copy capture.mts
// saved, as of the moment it was saved.
//
//   npx tsx scripts/trial/read.mts <trial-name> [reader-label]
//
// Each contestant is a fetcher's copy of the page (ours, Jina, Firecrawl)
// read by today's reader (readPageFor, the live watch's own). It reads
// the saved files only: nothing is fetched from the shul's site again, and
// the database is never touched (the guard below refuses it). What each
// read gives goes to items/<id>/read-<fetcher>.json, for judge.mts.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}

// The reader needs no database here: nothing in it is ours to look up
// except the guide's other listings, which this run doesn't pass.
const db = process.env.NEXT_PUBLIC_SUPABASE_URL
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if ((db && target.startsWith(db)) || target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { readPageFor } = await import('../../src/lib/listingPageRun')

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/read.mts <trial-name>')
  process.exit(1)
}
const dir = path.resolve('trials', name, 'items')
const FETCHERS = ['ours', 'jina', 'firecrawl'] as const

type Job = { id: string; fetcher: (typeof FETCHERS)[number] }
const jobs: Job[] = readdirSync(dir).sort().flatMap((id) => FETCHERS.map((fetcher) => ({ id, fetcher })))

async function run({ id, fetcher }: Job) {
  const itemDir = path.join(dir, id)
  const meta = JSON.parse(readFileSync(path.join(itemDir, 'meta.json'), 'utf8'))
  const saved = JSON.parse(readFileSync(path.join(itemDir, `${fetcher}.json`), 'utf8'))
  const out = path.join(itemDir, `read-${fetcher}.json`)
  if (!saved || 'error' in saved) {
    writeFileSync(out, JSON.stringify({ fetchFailed: saved?.error ?? 'nothing saved' }))
    return `${id} ${fetcher}: couldn’t fetch`
  }
  // Ours is the reader's own source (a calendar's weeks, pictures and all);
  // the others are a page's words, as the live watch reads any page's.
  const source = fetcher === 'ours' ? saved : { url: meta.url, text: saved.text, pdf: null }
  const started = Date.now()
  try {
    const reading = await readPageFor(meta.listing, meta.category, meta.reads, source, { apiKey: apiKey!, communityName: meta.communityName, where: meta.where, now: meta.capturedAt, watchUrl: meta.url })
    writeFileSync(out, JSON.stringify({ read: reading.read, note: reading.note ?? null, unread: reading.unread ?? null, ms: Date.now() - started }, null, 1))
    return `${id} ${fetcher}: ${reading.read.length} lines`
  } catch (err) {
    writeFileSync(out, JSON.stringify({ readFailed: err instanceof Error ? err.message : String(err) }))
    return `${id} ${fetcher}: failed (${err instanceof Error ? err.message : err})`
  }
}

for (let i = 0; i < jobs.length; i += 6) console.log((await Promise.all(jobs.slice(i, i + 6).map(run))).join('\n'))
console.log('Read. Next: npx tsx scripts/trial/judge.mts', name)
