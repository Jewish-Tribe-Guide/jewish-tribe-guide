// The set-aside cities (Dec 22): shuls the reader was never tuned on, to be
// judged before the reader is touched and never fixed against. The user,
// Dec 22, agreeing Claude could be fixer and judge: the honest score is
// the one on pages nobody tuned for.
//
//   npx tsx scripts/trial/setAside.mts <trial-name>
//
// Google's places of the kind "synagogue" around each centre below, each
// with the website Google has for it; a shul whose site any earlier trial
// used is left out (trials/*/shuls.json), and so is one with no website.
// Writes trials/<name>/shuls.json for fresh.mts. Only a shul's name and
// website are kept. Reads Google and nothing else; no database.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const key = process.env.GOOGLE_MAPS_SERVER_KEY
const name = process.argv[2]
if (!name || !key) {
  console.error('Usage: npx tsx scripts/trial/setAside.mts <trial-name>; needs GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}

/** Cities no trial has read a shul from. BATCH=2 (Dec 23) is a second,
 *  fresh set: by then the first had been looked at many times. */
const SECOND = [
  { city: 'Chicago', lat: 42.004, lng: -87.699, timezone: 'America/Chicago' },
  { city: 'Miami', lat: 25.933, lng: -80.163, timezone: 'America/New_York' },
  { city: 'St. Louis', lat: 38.664, lng: -90.335, timezone: 'America/Chicago' },
]
/** BATCH=3 (Dec 23): a third, after the faults of the second were fixed as
 *  rules, to see whether they hold on places nobody has read. */
const THIRD = [
  { city: 'Baltimore', lat: 39.3655, lng: -76.7075, timezone: 'America/New_York' },
  { city: 'Los Angeles', lat: 34.0552, lng: -118.3837, timezone: 'America/Los_Angeles' },
  { city: 'Atlanta', lat: 33.8152, lng: -84.3271, timezone: 'America/New_York' },
]
/** BATCH=4 (Dec 23): a fourth, after the third's faults were rules and
 *  the two flags for what's missed were built, to see whether new kinds
 *  of fault are still arriving at five a batch (the user: "start the
 *  fresh batch"). */
const FOURTH = [
  { city: 'Houston', lat: 29.687, lng: -95.458, timezone: 'America/Chicago' },
  { city: 'Seattle', lat: 47.551, lng: -122.266, timezone: 'America/Los_Angeles' },
  { city: 'Minneapolis', lat: 44.948, lng: -93.348, timezone: 'America/Chicago' },
]
const FIRST = [
  { city: 'Cleveland', lat: 41.4995, lng: -81.5235, timezone: 'America/New_York' },
  { city: 'Boston', lat: 42.3398, lng: -71.1524, timezone: 'America/New_York' },
  { city: 'Detroit', lat: 42.4667, lng: -83.2132, timezone: 'America/Detroit' },
]
const CENTRES = process.env.BATCH === '4' ? FOURTH : process.env.BATCH === '3' ? THIRD : process.env.BATCH === '2' ? SECOND : FIRST
/** How many shuls a city gives. */
const EACH = Number(process.env.EACH ?? 8)

const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0].toLowerCase()
const used = new Set<string>()
for (const t of readdirSync('trials')) {
  const file = path.join('trials', t, 'shuls.json')
  if (!existsSync(file)) continue
  try {
    for (const s of JSON.parse(readFileSync(file, 'utf8')) as { website?: string }[]) if (s.website) used.add(host(s.website))
  } catch {
    // A trial still being written.
  }
}

const out: { shul: string; website: string; timezone: string; city: string }[] = []
for (const c of CENTRES) {
  const res = await fetch(`https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${c.lat},${c.lng}&radius=8000&type=synagogue&key=${key}`)
  const found = ((await res.json()) as { results?: { place_id: string; name: string; business_status?: string }[] }).results ?? []
  let kept = 0
  for (const p of found) {
    if (kept >= EACH) break
    if (p.business_status && p.business_status !== 'OPERATIONAL') continue
    const d = (await (await fetch(`https://maps.googleapis.com/maps/api/place/details/json?place_id=${p.place_id}&fields=name,website&key=${key}`)).json()) as { result?: { name?: string; website?: string } }
    const website = d.result?.website
    if (!website || used.has(host(website)) || /facebook\.com|instagram\.com/.test(website)) continue
    used.add(host(website))
    out.push({ shul: p.name, website, timezone: c.timezone, city: c.city })
    kept++
  }
  console.log(`${c.city}: ${found.length} found, ${kept} kept`)
}
mkdirSync(path.join('trials', name), { recursive: true })
writeFileSync(path.join('trials', name, 'shuls.json'), JSON.stringify(out, null, 1))
for (const s of out) console.log(`  ${s.city}: ${s.shul}  ${s.website}`)
