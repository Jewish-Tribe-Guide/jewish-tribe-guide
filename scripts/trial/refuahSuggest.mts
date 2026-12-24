// Hospitals suggested from Refuah's own list, a dry run (Dec 23): what
// the Refuah watch would suggest adding to a community's hospitals page
// today (src/lib/refuahSuggestRun.ts), nothing filed and Google not asked.
//
//   npx tsx scripts/trial/refuahSuggest.mts [community]
//
// Reads the live database with the read-only key (anything but a read
// sent there is refused before it leaves) and Refuah's public data
// service. No AI. Writes nothing anywhere.

import { existsSync } from 'node:fs'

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
const { suggestRefuahHospitals } = await import('../../src/lib/refuahSuggestRun')

const community = process.argv[2] ?? 'philly'
const got = await suggestRefuahHospitals(community, { dry: true, most: 40 })
if (!got.ok) {
  console.error(got.error)
  process.exit(1)
}
console.log(`${community}: Refuah has ${got.suggested.length} hospital${got.suggested.length === 1 ? '' : 's'} near it that the guide doesn't`)
for (const s of got.suggested) console.log(`- ${s.name}  (${s.address})\n    ${s.miles.toFixed(1)} mi from the centre; ${s.contacts ? `${s.contacts} contacts on Refuah` : 'nothing recorded on Refuah yet'}${s.beside ? `; beside the guide's ${s.beside}` : ''}`)
process.exit(0)
