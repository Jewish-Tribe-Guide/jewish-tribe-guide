// The kosher list trial's third step (Dec 21): can a place an agency's list
// names be turned into a real place on Google? The kosher watches file a
// place we don't have with the place Google finds for its name and address
// (kosherListRun.ts, askGoogleIfOpen), and approving it fills the listing
// from that place. This asks Google the same way for the places the Philly
// lists have that we don't, and for a sample of every other list, and says
// whether Google's place looks like the one the list means. Reads Google
// only: writes nothing anywhere but the trial's folder.
//
//   npx tsx scripts/trial/kosherGoogle.mts <read-trial> <match-trial> <google-trial>
//
// Then judge it: JUDGE_KIND=places npx tsx scripts/trial/judge.mts <google-trial>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [readTrial, matchTrial, googleTrial] = process.argv.slice(2)
if (!readTrial || !matchTrial || !googleTrial) {
  console.error('Usage: npx tsx scripts/trial/kosherGoogle.mts <read-trial> <match-trial> <google-trial>')
  process.exit(1)
}
const key = process.env.GOOGLE_MAPS_SERVER_KEY
if (!key) {
  console.error('Needs GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}
const { namesOverlap } = await import('../../src/lib/googlePlaces')

type Place = { name: string; address?: string; city?: string; state?: string; store_type?: string; food_type?: string; kind?: string }
type Found = { placeId: string; name: string; address: string; status: string; types: string[] } | null

/** Find Place, as the watches ask it, with the address and kind of place
 *  too so the judge can see what Google picked. */
async function ask(input: string): Promise<Found> {
  const url =
    `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(input)}` +
    `&inputtype=textquery&fields=place_id,name,formatted_address,business_status,types&key=${key}`
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  const data = (await res.json()) as { status: string; error_message?: string; candidates?: { place_id: string; name?: string; formatted_address?: string; business_status?: string; types?: string[] }[] }
  if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') throw new Error(`${data.status} ${data.error_message ?? ''}`)
  const c = data.candidates?.[0]
  return c ? { placeId: c.place_id, name: c.name ?? '', address: c.formatted_address ?? '', status: c.business_status ?? '', types: c.types ?? [] } : null
}

const FOOD = /restaurant|bakery|cafe|meal_takeaway|meal_delivery|food|grocery|supermarket|store|bar/
const number = (a: string) => a.match(/\b(\d+)[a-z]?\b/i)?.[1] ?? null

/** Google's place beside the list's: the verdict a person would check. */
function verdict(p: Place, g: Found): string {
  if (!g) return 'Google couldn’t find it'
  const sameName = namesOverlap(g.name, p.name)
  const listNumber = number(p.address ?? '')
  const sameNumber = !listNumber || number(g.address) === listNumber
  const closed = g.status === 'CLOSED_PERMANENTLY' ? ', permanently closed' : g.status === 'CLOSED_TEMPORARILY' ? ', temporarily closed' : ''
  const food = g.types.some((t) => FOOD.test(t)) ? '' : ` (Google calls it ${g.types.slice(0, 2).join(', ') || 'nothing'})`
  if (sameName && sameNumber) return `same place${listNumber ? '' : ' by name (the list gives no street number)'}${closed}${food}`
  if (sameName) return `same name, different address${closed}${food}`
  return `different name${sameNumber && listNumber ? ', same address' : ''}${closed}${food}`
}

// Which places: what each Philly list has that we don't; a sample of the rest.
// KCL gives names only, so its town (Lakewood, where its PDF is) goes with them.
const PHILLY: Record<string, { item: string; town?: string; sample?: number }> = {
  'keystone-k': { item: 'keystone-k' },
  'mekor-habracha': { item: 'mekor-habracha' },
  ikc: { item: 'ikc' },
  kcl: { item: 'kcl', town: 'Lakewood, NJ', sample: 30 },
}
const OTHERS = ['star-k', 'crc-establishments', 'ou-restaurants', 'lighthouse-kosher', 'vkm']
const SAMPLE = 20

/** Every nth, so a sample isn't just the list's first letter. */
const spread = <T,>(xs: T[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.floor((i * xs.length) / n)]))

const root = path.resolve('trials', googleTrial)
mkdirSync(path.join(root, 'items'), { recursive: true })
const summary: Record<string, unknown>[] = []
let calls = 0

const jobs: { item: string; agency: string; url: string; places: Place[]; town?: string }[] = []
for (const [item, o] of Object.entries(PHILLY)) {
  const file = path.resolve('trials', matchTrial, 'items', o.item, 'new.json')
  if (!existsSync(file)) continue
  const meta = JSON.parse(readFileSync(path.resolve('trials', readTrial, 'items', item, 'meta.json'), 'utf8'))
  const all = JSON.parse(readFileSync(file, 'utf8')) as Place[]
  jobs.push({ item, agency: `${meta.shul}: places we don’t have${o.sample && all.length > o.sample ? ` (${o.sample} of ${all.length})` : ''}`, url: meta.url, places: spread(all, o.sample ?? all.length), town: o.town })
}
for (const item of OTHERS) {
  const file = path.resolve('trials', readTrial, 'items', item, 'read-ours.json')
  if (!existsSync(file)) continue
  const meta = JSON.parse(readFileSync(path.resolve('trials', readTrial, 'items', item, 'meta.json'), 'utf8'))
  // Places you can walk into: Lighthouse's food products and camps aren't
  // listings (the user's question, Dec 21; not decided).
  const all = (JSON.parse(readFileSync(file, 'utf8')).places as Place[]).filter((p) => !/product|camp|school|universit/i.test(p.kind ?? ''))
  jobs.push({ item, agency: `${meta.shul}: a sample (${Math.min(SAMPLE, all.length)} of ${all.length})`, url: meta.url, places: spread(all, SAMPLE) })
}

for (const j of jobs) {
  console.log(`${j.agency}`)
  const lines: string[] = []
  const counts: Record<string, number> = {}
  for (const p of j.places) {
    const where = [p.address, p.city, p.state].filter(Boolean).join(', ') || j.town || ''
    let g: Found = null
    try {
      calls++
      g = await ask([p.name, where].filter(Boolean).join(', '))
    } catch (err) {
      lines.push(`${p.name} (${where || 'no address'}) → Google failed: ${err instanceof Error ? err.message : err}`)
      continue
    }
    const v = verdict(p, g)
    const head = v.split(/[,(]/)[0].trim()
    counts[head] = (counts[head] ?? 0) + 1
    const facts = [p.store_type, p.food_type].filter(Boolean).join(', ')
    lines.push(`${p.name} (${where || 'no address'})${facts ? ` [${facts}]` : ''} → Google: ${g ? `${g.name}, ${g.address}` : '—'} → ${v}`)
  }
  const dir = path.join(root, 'items', j.item)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines }, null, 1))
  writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: j.agency, url: j.url }, null, 1))
  const shot = path.resolve('trials', readTrial, 'items', j.item, 'shot.jpg')
  if (existsSync(shot)) writeFileSync(path.join(dir, 'shot.jpg'), readFileSync(shot))
  console.log(' ', counts)
  summary.push({ list: j.agency, asked: j.places.length, ...counts })
}
writeFileSync(path.join(root, 'summary.json'), JSON.stringify(summary, null, 1))
console.log(`${calls} Google calls`)
