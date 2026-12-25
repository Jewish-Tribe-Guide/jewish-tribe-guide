// The list exam, its first part (Dec 25): is a page a list of places, a
// page that links to its list, or one place's own site? The Add box's own
// look (lookAtGiven: the count of addresses, then the reader, checked)
// run on real addresses whose answer a person knows.
//
//   npx tsx scripts/exam/lists.mts            every case
//   npx tsx scripts/exam/lists.mts kcl        cases whose address has "kcl"
//
// The cases are addresses and answers only (exam/lists/cases.json), so the
// pages are read live: a site that changes can change a result. It asks
// the AI and opens public pages; no Google, no database.
import { existsSync, readFileSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (/supabase|googleapis/.test(target)) throw new Error(`Exam: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

type Case = { url: string; is: 'list' | 'list-file' | 'place'; note?: string }
const only = process.argv[2]
const cases = (JSON.parse(readFileSync('exam/lists/cases.json', 'utf8')) as Case[]).filter((c) => !only || c.url.includes(only))
const { draftReach, findGiven } = await import('../../src/lib/placeDraftRun')
const reach = draftReach(apiKey, { name: 'Exam', timezone: 'America/New_York', mapCenter: { lat: 0, lng: 0 } } as never)
// Nothing is asked of Google: a page that isn't a list stops there.
const noGoogle = { ...reach, search: async () => { throw new Error('one place') }, place: async () => null }
let right = 0
for (const c of cases) {
  const t = Date.now()
  let got: string
  let where = ''
  try {
    const a = await findGiven(c.url, { community: { region: 'Nowhere, ZZ' } as never, categories: [], listed: [], waiting: [] }, noGoogle as never)
    got = a.ok ? 'place' : a.why === 'list' ? 'list' : a.why === 'list-file' ? 'list-file' : a.why
    if (!a.ok && a.why === 'list') where = a.home.url
  } catch (e) {
    got = /one place/.test(String(e)) ? 'place' : `error: ${String(e).slice(0, 60)}`
  }
  if (got === c.is) right++
  console.log(`${got === c.is ? 'right' : 'WRONG'}  ${c.url}  wanted ${c.is}, got ${got}${where && where !== c.url ? ` (at ${where})` : ''}  ${Math.round((Date.now() - t) / 1000)}s`)
}
console.log(`\nlists, what a page is: ${right} of ${cases.length} right`)
await reach.close?.().catch(() => {})
process.exit(0)
