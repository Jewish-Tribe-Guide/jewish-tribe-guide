// A food place traced to its certifier's list (Dec 23; the user: "any
// place that has a certification should be able to be traced back to
// that place's certification website"). After wholeListing.mts:
// - each food draft's certifier, as its own site named it
//   (supervisionSaid.ts), is matched to an agency and its list
//   (kosherAgencies.ts);
// - each such list is read once by the general list reader
//   (kosherLists.mts);
// - every food place of the trial is then looked for on those lists, by
//   name and street number (placeMatch.ts), the ones whose own site named
//   no one included: one place's site is enough to find the agency, and
//   the agency's list speaks for the rest.
// Writes chain.json and prints it. A place on no list read stays blank.
//
//   npx tsx scripts/trial/kosherChain.mts <whole-trial-name>     (SKIP_RUN=1: lists already read)
//
// Asks the AI once for each list's page. No database.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const [name] = process.argv.slice(2)
if (!name) {
  console.error('Usage: npx tsx scripts/trial/kosherChain.mts <whole-trial-name>')
  process.exit(1)
}
const { agencyNamed } = await import('../../src/lib/kosherAgencies')
const { sameName, streetNumber } = await import('../../src/lib/placeMatch')
const T = (...p: string[]) => path.resolve('trials', ...p)
type Draft = { kind: string; name: string; place: { address: string | null } | null; certifiedBy?: { agency: string; quote: string } | null }
const food = (JSON.parse(readFileSync(T(name, 'draft.json'), 'utf8')) as Draft[]).filter((d) => d.kind === 'food')

const lists = new Map<string, { agency: string; url: string; namedBy: string[] }>()
for (const d of food) {
  const known = d.certifiedBy ? agencyNamed(d.certifiedBy.agency) : null
  if (d.certifiedBy && !known) console.log(`${d.name}: names “${d.certifiedBy.agency}”, an agency whose list isn’t known here`)
  if (!known) continue
  const l = lists.get(known.list) ?? { agency: known.agency, url: known.list, namedBy: [] }
  l.namedBy.push(d.name)
  lists.set(known.list, l)
}
const chain = `${name}-chain`
mkdirSync(T(chain), { recursive: true })
writeFileSync(T(chain, 'lists.json'), JSON.stringify([...lists.values()].map((l) => ({ agency: l.agency, url: l.url })), null, 1))
if (lists.size && !process.env.SKIP_RUN) {
  console.log(`… reading ${lists.size} list(s): ${[...lists.values()].map((l) => l.agency).join(', ')}`)
  const r = spawnSync('npx', ['tsx', 'scripts/trial/kosherLists.mts', chain], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  writeFileSync(T(chain, 'lists.log'), `${r.stdout}\n${r.stderr}`)
}
type Listed = { name: string; address?: string; city?: string; kind?: string; store_type?: string; food_type?: string }
const read: { agency: string; places: Listed[] }[] = []
const items = T(chain, 'items')
for (const f of existsSync(items) ? readdirSync(items) : []) {
  try {
    const meta = JSON.parse(readFileSync(path.join(items, f, 'meta.json'), 'utf8')) as { shul?: string }
    read.push({ agency: meta.shul?.split(' · ')[0] ?? f, places: (JSON.parse(readFileSync(path.join(items, f, 'read-ours.json'), 'utf8')) as { places?: Listed[] }).places ?? [] })
  } catch { /* not read */ }
}
const out = food.map((d) => {
  const at = streetNumber(d.place?.address ?? '')
  for (const l of read) {
    const named = l.places.filter((p) => sameName(p.name, d.name) || sameName(d.name, p.name))
    // The same name at the same street number; a name on the list once,
    // with no address there, is taken on its name.
    const hit = named.find((p) => p.address && at && streetNumber(p.address) === at) ?? (named.length === 1 && !named[0].address ? named[0] : null)
    if (hit) return { name: d.name, saidOnItsSite: d.certifiedBy?.agency ?? null, onList: l.agency, as: hit.name, listAddress: hit.address ?? null, kind: hit.store_type || hit.kind || null, foodType: hit.food_type || null }
    if (named.length) return { name: d.name, saidOnItsSite: d.certifiedBy?.agency ?? null, onList: null, why: `${l.agency} lists ${named.map((p) => `${p.name} (${p.address ?? 'no address'})`).join('; ')}, at another address` }
  }
  return { name: d.name, saidOnItsSite: d.certifiedBy?.agency ?? null, onList: null, why: read.length ? 'on no list read' : 'no list to read: no place’s site named a known agency' }
})
writeFileSync(T(name, 'chain.json'), JSON.stringify(out, null, 1))
for (const l of read) console.log(`${l.agency}: ${l.places.length} places read`)
for (const o of out) console.log(`${o.name}: its site ${o.saidOnItsSite ? `names ${o.saidOnItsSite}` : 'names no one'} → ${o.onList ? `on ${o.onList}’s list as “${o.as}”${o.listAddress ? `, ${o.listAddress}` : ''}${o.kind ? ` · ${o.kind}` : ''}${o.foodType ? ` · ${o.foodType}` : ''}` : o.why}`)
process.exit(0)
