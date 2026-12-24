// Bikur cholim on hospitals nobody has tried (Dec 23; the user: "Yes,
// start it"). The Refuah watch matches a hospital to Refuah's record by
// map position (refuahMatch.ts) and was checked on Philly's seven. Here:
// the hospitals Google gives around three other cities, matched the same
// way, and what Refuah holds for each one matched.
//
//   npx tsx scripts/trial/refuahFresh.mts [trial-name]
//
// For each hospital: matched, too far (with Refuah's nearest and how
// far), or not on Refuah; and for a match, Refuah's own name and address
// beside Google's, and how many liaisons and services of each kind it
// has. Reads Google (one search a city) and Refuah's public data
// service. No AI, no database. Only a hospital's name, address and
// position are kept; nobody's name or phone is written out.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const key = process.env.GOOGLE_MAPS_SERVER_KEY
if (!key) {
  console.error('Needs GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { matchRefuah } = await import('../../src/lib/refuahMatch')
const { readRefuahHospital, readRefuahNear } = await import('../../src/lib/refuahRun')
const { refuahHasEntries, refuahKind } = await import('../../src/lib/refuahWatch')

const CITIES = [
  { city: 'Baltimore', lat: 39.3299, lng: -76.6205 },
  { city: 'Chicago', lat: 41.8947, lng: -87.6205 },
  { city: 'Los Angeles', lat: 34.0752, lng: -118.3801 },
]
const EACH = Number(process.env.EACH ?? 8)
const name = process.argv[2] ?? '2026-12-23-refuah-fresh'
const dir = path.resolve('trials', name)
mkdirSync(dir, { recursive: true })

const lines: string[] = []
const say = (l: string) => { console.log(l); lines.push(l) }
const tally = { matched: 0, tooFar: 0, notListed: 0, taken: 0, withEntries: 0, otherName: 0 }
for (const c of CITIES) {
  const res = await fetch(`https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${c.lat},${c.lng}&radius=12000&type=hospital&keyword=hospital&key=${key}`)
  const found = (((await res.json()) as { results?: { place_id: string; name: string; vicinity?: string; business_status?: string; user_ratings_total?: number; geometry?: { location?: { lat: number; lng: number } } }[] }).results ?? [])
    .filter((p) => (!p.business_status || p.business_status === 'OPERATIONAL') && p.geometry?.location)
    // The big ones first: a guide lists a city's hospitals, not its clinics.
    .sort((a, b) => (b.user_ratings_total ?? 0) - (a.user_ratings_total ?? 0))
    .slice(0, EACH)
  const hospitals = found.map((p) => ({ id: p.place_id, name: p.name, address: p.vicinity ?? '', geo: { lat: p.geometry!.location!.lat, lng: p.geometry!.location!.lng } }))
  say(`\n## ${c.city}: ${hospitals.length} hospitals`)
  const list = await readRefuahNear(hospitals.map((h) => h.geo))
  if ('error' in list) { say(`  ${list.error}`); continue }
  const matches = matchRefuah(hospitals, list)
  for (const h of hospitals) {
    const m = matches.get(h.id)
    if (!m || m.state === 'not_listed' || m.state === 'no_position') { tally.notListed++; say(`- ${h.name} (${h.address})\n    not on Refuah`); continue }
    if (m.state === 'too_far') { tally.tooFar++; say(`- ${h.name} (${h.address})\n    too far: Refuah's nearest is ${m.nearest.name} (${m.nearest.formattedAddress ?? '?'}), ${m.miles.toFixed(2)} mi`); continue }
    if (m.state === 'other_name') { tally.otherName++; say(`- ${h.name} (${h.address})\n    waits: Refuah's ${m.refuah.name} is ${m.miles.toFixed(2)} mi away under another name`); continue }
    if (m.state === 'taken') { tally.taken++; say(`- ${h.name} (${h.address})\n    Refuah's ${m.refuah.name} is nearer another of these`); continue }
    tally.matched++
    const record = await readRefuahHospital(m.refuah._id)
    if ('error' in record) { say(`- ${h.name} (${h.address})\n    matched ${m.refuah.name}, ${m.miles.toFixed(2)} mi; ${record.error}`); continue }
    const kinds = new Map<string, number>()
    for (const s of record.services ?? []) kinds.set(refuahKind(s.type), (kinds.get(refuahKind(s.type)) ?? 0) + 1)
    if (refuahHasEntries(record)) tally.withEntries++
    say(`- ${h.name} (${h.address})\n    matched Refuah's ${m.refuah.name} (${m.refuah.formattedAddress ?? '?'}), ${m.miles.toFixed(2)} mi\n    ${record.liaisons?.length ?? 0} liaisons; services: ${[...kinds].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`)
  }
}
say(`\nMatched ${tally.matched} (${tally.withEntries} with something on Refuah); too far ${tally.tooFar}; not on Refuah ${tally.notListed}; lost to a nearer one ${tally.taken}; another name, waiting ${tally.otherName}.`)
writeFileSync(path.join(dir, 'result.txt'), lines.join('\n'))
process.exit(0)
