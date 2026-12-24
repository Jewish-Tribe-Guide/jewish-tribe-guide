// The whole-listing test's Google step (Dec 23; the user: "can we put
// together a whole listing"). For each place in trials/<name>/places.json
// ([{ kind, name, where, website? }]): Google's place by name and where,
// then what Google keeps for a listing: address, phone, hours, website,
// whether it is open. A place given with a website is taken only when
// Google's website is on the same site. Writes google.json, and
// shuls.json ([{ shul, website }]) for the logo trial.
//
//   npx tsx scripts/trial/wholeGoogle.mts <trial-name>
//
// Reads Google and nothing else. Google's names and addresses stay in
// trials/, which git ignores.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const key = process.env.GOOGLE_MAPS_SERVER_KEY
const [name] = process.argv.slice(2)
if (!name || !key) {
  console.error('Usage: npx tsx scripts/trial/wholeGoogle.mts <trial-name>; needs GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}
const { fetchPlaceSync, namesOverlap } = await import('../../src/lib/googlePlaces')
const dir = path.resolve('trials', name)
const places = JSON.parse(readFileSync(path.join(dir, 'places.json'), 'utf8')) as { kind: string; name: string; where: string; website?: string }[]
const site = (u: string | null | undefined) => { try { return new URL(u!).hostname.replace(/^www\./, '').toLowerCase() } catch { return null } }
const out: unknown[] = []
for (const p of places) {
  const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(`${p.name} ${p.where}`)}&inputtype=textquery&fields=place_id,name,formatted_address&key=${key}`
  const c = ((await (await fetch(url)).json()) as { candidates?: { place_id: string; name?: string }[] }).candidates?.[0]
  const g = c ? await fetchPlaceSync(c.place_id) : null
  const same = g && (p.website ? site(g.website) === site(p.website) : namesOverlap(g.name ?? '', p.name))
  const days = g?.hours ? Object.keys(g.hours as object).length : 0
  console.log(`${p.kind} | ${p.name}: ${!g ? 'no Google place' : !same ? `Google has ${g.name} (${g.website ?? 'no website'}), not taken` : `${g.name} | ${g.address} | phone ${g.phone ? 'yes' : 'no'} | hours ${days ? 'yes' : 'no'} | ${g.businessStatus} | ${g.website ?? 'no website'}`}`)
  out.push({ ...p, google: same ? g : null, offered: same ? null : g?.name ?? null })
}
writeFileSync(path.join(dir, 'google.json'), JSON.stringify(out, null, 1))
writeFileSync(path.join(dir, 'shuls.json'), JSON.stringify(out.map((o) => { const x = o as { name: string; website?: string; google: { website: string | null } | null }; return { shul: x.name, website: x.website ?? x.google?.website ?? '' } }).filter((s) => s.website), null, 1))
process.exit(0)
