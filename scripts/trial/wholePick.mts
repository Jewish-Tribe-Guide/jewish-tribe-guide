// Places for the whole-listing test in a city never read (Dec 23): the
// first synagogues, kosher restaurants and mikvah Google gives for the
// city, in Google's own order, each with a website, none whose site an
// earlier trial used. Writes trials/<name>/places.json for
// wholeListing.mts. The restaurants come with no kosher list behind
// them: whether one is kosher, and under whom, is for its own site to say.
//
//   npx tsx scripts/trial/wholePick.mts <trial-name> "<City, ST>" [shuls food mikvahs]
//
// Reads Google and nothing else.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const key = process.env.GOOGLE_MAPS_SERVER_KEY
const [name, city, ...counts] = process.argv.slice(2)
if (!name || !city || !key) {
  console.error('Usage: npx tsx scripts/trial/wholePick.mts <trial-name> "<City, ST>" [shuls food mikvahs]; needs GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}
const [nShuls = 5, nFood = 4, nMikvahs = 1] = counts.map(Number)
const { fetchPlaceSync } = await import('../../src/lib/googlePlaces')
const site = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase() } catch { return '' } }
const used = new Set<string>()
for (const t of readdirSync('trials')) {
  for (const f of ['shuls.json', 'mikvahs.json']) {
    const file = path.join('trials', t, f)
    if (!existsSync(file)) continue
    try { for (const s of JSON.parse(readFileSync(file, 'utf8')) as { website?: string }[]) if (s.website) used.add(site(s.website)) } catch { /* not a list */ }
  }
}
const places: unknown[] = []
for (const [kind, query, n] of [['shul', 'synagogue', nShuls], ['food', 'kosher restaurant', nFood], ['mikvah', 'mikvah', nMikvahs]] as const) {
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(`${query} in ${city}`)}&key=${key}`
  const found = ((await (await fetch(url)).json()) as { results?: { place_id: string; name: string; formatted_address: string }[] }).results ?? []
  let took = 0
  for (const r of found) {
    if (took >= n) break
    const g = await fetchPlaceSync(r.place_id)
    if (!g?.website || g.businessStatus !== 'OPERATIONAL' || used.has(site(g.website))) { console.log(`  passed over: ${r.name} (${!g?.website ? 'no website' : g.businessStatus !== 'OPERATIONAL' ? 'not open' : 'its site was read before'})`); continue }
    used.add(site(g.website))
    took++
    console.log(`${kind} | ${r.name} | ${r.formatted_address} | ${g.website}`)
    places.push({ kind, name: r.name, where: r.formatted_address.replace(/, USA$/, ''), ...(kind === 'food' ? {} : { website: g.website }) })
  }
}
mkdirSync(path.resolve('trials', name), { recursive: true })
writeFileSync(path.resolve('trials', name, 'places.json'), JSON.stringify(places, null, 1))
process.exit(0)
