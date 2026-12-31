// Who said so, and when, counted (docs/design.md, step 3): for every
// approved place of a community on the LIVE database, each fact it holds
// and whether the site knows who gave or last confirmed it and when
// (src/lib/factWitness.ts). Reads only; saves nothing.
//
//   npx tsx scripts/facts-count.mts            # philly
//   npx tsx scripts/facts-count.mts --community=ues
//   npx tsx scripts/facts-count.mts --since=2026-12-30T17:09:00Z
//
// The measure for step 3: run before and after a change to how facts are
// recorded. First run, Dec 28, 2026: 1,436 facts on Philly's 171 places,
// 61% with a date, 48% with a date and a known source.
//
// --since is step 3's finish line: of the facts given or confirmed at or
// after that moment (when its second part was deployed), how many say who,
// and each one that doesn't, by place. A fact written since with no date
// at all can't be told from an old one, and isn't counted by it.

import { existsSync } from 'node:fs'
import { readLiveWithReadKey } from './liveReadKey.mjs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

const url = process.env.PROD_SUPABASE_URL
const key = process.env.PROD_SUPABASE_READ_KEY
if (!url || !key) {
  console.error('Needs PROD_SUPABASE_URL and PROD_SUPABASE_READ_KEY.')
  process.exit(1)
}
readLiveWithReadKey()

// Reads only, and made so: anything but a read sent to the live database
// throws before it leaves this process.
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (target.startsWith(url) && method !== 'GET' && method !== 'HEAD') throw new Error(`Read only: refused ${method} ${target}`)
  return realFetch(input, init)
}) as typeof fetch

process.env.NEXT_PUBLIC_SUPABASE_URL = url
process.env.SUPABASE_SERVICE_ROLE_KEY = key

const { listCategoriesUncached } = await import('../src/lib/categoryStore')
const { normalizeRow } = await import('../src/lib/resourceShape')
const { getAdminClient } = await import('../src/lib/supabase/admin')
const { hechsherFieldOf } = await import('../src/lib/categories')
const { factsOf, GOOGLE } = await import('../src/lib/factWitness')

const community = process.argv.find((a) => a.startsWith('--community='))?.split('=')[1] ?? 'philly'
const sinceArg = process.argv.find((a) => a.startsWith('--since='))?.split('=')[1]
const since = sinceArg ? Date.parse(sinceArg) : null
if (sinceArg && !Number.isFinite(since)) {
  console.error(`--since isn’t a date: ${sinceArg}`)
  process.exit(1)
}
const recent = { facts: 0, check: 0, person: 0, nobody: [] as string[], by: {} as Record<string, number> }
const categories = await listCategoriesUncached(community)
const rows: Record<string, unknown>[] = []
for (let from = 0; ; from += 1000) {
  const { data, error } = await getAdminClient().from('resource').select('*').eq('community_id', community).eq('status', 'approved').range(from, from + 999)
  if (error) throw new Error(error.message)
  rows.push(...((data ?? []) as Record<string, unknown>[]))
  if ((data ?? []).length < 1000) break
}

type Tally = { facts: number; dated: number; check: number; google: number; person: number; unknown: number; month: number; quarter: number; older: number }
const tally: Record<string, Tally> = {}
const sources: Record<string, number> = {}
const now = Date.now()
let places = 0
for (const row of rows) {
  const category = categories.find((c) => c.id === row.category)
  if (!category) continue
  places++
  const hechsher = hechsherFieldOf(category)?.key
  const item = normalizeRow(row as never)
  for (const { key, witness } of factsOf(item, category)) {
    const f = category.detailFields.find((d) => d.key === key)
    const kind =
      key === 'address' ? 'Address'
      : key === 'phone' ? 'Phone'
      : !f ? 'Other'
      : f.type === 'minyanim' ? 'Davening times'
      : f.type === 'hours' ? 'Hours'
      : key === hechsher ? 'Hechsher'
      : f.type === 'contacts' ? 'Contacts in a box'
      : f.type === 'url' ? (key === 'website' ? 'Website' : 'Other links')
      : f.type === 'tel' ? 'Other phones'
      : f.type === 'textarea' ? 'Description and notes'
      : f.type === 'select' || f.type === 'boolean' ? 'Kind of place, services'
      : f.type === 'image' ? 'Photos'
      : f.type === 'tags' || f.type === 'text' ? 'Tags and short text'
      : `Other (${f.type})`
    const t = (tally[kind] ??= { facts: 0, dated: 0, check: 0, google: 0, person: 0, unknown: 0, month: 0, quarter: 0, older: 0 })
    t.facts++
    if (!witness) continue
    t.dated++
    if (witness.who === 'check') {
      if (witness.name === GOOGLE) t.google++
      else t.check++
      sources[witness.name] = (sources[witness.name] ?? 0) + 1
    } else t[witness.who]++
    if (since !== null && Date.parse(witness.at) >= since) {
      recent.facts++
      if (witness.who === 'unknown') recent.nobody.push(`${String(row.name)}: ${key}, ${witness.at}`)
      else {
        recent[witness.who]++
        const name = witness.who === 'check' ? witness.name : `a person (${witness.by})`
        recent.by[name] = (recent.by[name] ?? 0) + 1
      }
    }
    const days = (now - Date.parse(witness.at)) / 86_400_000
    if (days <= 30) t.month++
    else if (days <= 90) t.quarter++
    else t.older++
  }
}

const pad = (v: string | number, n: number) => String(v).padStart(n)
console.log(`${community}: ${places} approved places on ${categories.length} pages`)
console.log(`${'Kind of fact'.padEnd(26)}${pad('facts', 6)}${pad('dated', 7)}  |${pad('a check', 9)}${pad('Google', 8)}${pad('a person', 10)}${pad('nobody', 8)}  |${pad('30 days', 9)}${pad('90', 5)}${pad('older', 7)}`)
for (const [kind, t] of Object.entries(tally).sort((a, b) => b[1].facts - a[1].facts))
  console.log(`${kind.padEnd(26)}${pad(t.facts, 6)}${pad(t.dated, 7)}  |${pad(t.check, 9)}${pad(t.google, 8)}${pad(t.person, 10)}${pad(t.unknown, 8)}  |${pad(t.month, 9)}${pad(t.quarter, 5)}${pad(t.older, 7)}`)
const all = Object.values(tally).reduce((a, t) => ({ facts: a.facts + t.facts, dated: a.dated + t.dated, known: a.known + t.check + t.google + t.person }), { facts: 0, dated: 0, known: 0 })
const pct = (n: number) => (all.facts ? Math.round((100 * n) / all.facts) : 0)
console.log(`\nAll facts ${all.facts}; with a date ${all.dated} (${pct(all.dated)}%); with a date and a known source ${all.known} (${pct(all.known)}%).`)
console.log('Checks that gave a date:', Object.entries(sources).sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} ${n}`).join(', '))
if (since !== null) {
  console.log(`\nGiven or confirmed since ${sinceArg}: ${recent.facts} facts; ${recent.check + recent.person} say who (${Object.entries(recent.by).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${c}`).join(', ') || 'none'}); ${recent.nobody.length} say nobody.`)
  for (const line of recent.nobody) console.log(`  nobody: ${line}`)
}
process.exit(0)
