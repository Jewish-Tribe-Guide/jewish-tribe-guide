// The kosher list trial's third step (Dec 21): can a place an agency's list
// names be turned into a real place on Google? The kosher watches file a
// place we don't have with the place Google finds for its name and address
// (kosherListRun.ts, askGoogleIfOpen), and approving it fills the listing
// from that place. This asks Google the same way for the places the Philly
// lists have that we don't, and for a sample of every other list, and says
// whether Google's place looks like the one the list means. Reads Google
// only: writes nothing anywhere but the trial's folder.
//
//   npx tsx scripts/trial/kosherGoogle.mts <read-trial> <match-trial> <google-trial> [--links <links-trial>] [--earlier <google-trial>]
//
// Since Dec 21 (the user: "yes try both", then "yes build it") it asks
// Google's text search once, for up to twenty places by the list's name and
// address, and chooses among them by what the list says, not Google's
// first guess:
//   1. the street number the list gives, or the one the links trial read
//      from the place's own certificate, page or website (--links);
//   2. else the website the list links (Lighthouse): Google's place with
//      that website;
//   3. else the one place of that name in the list's town or state.
// Before all that, a place the list links to Google Maps (Mekor's "Map")
// is the place that link opens, when its name, area and street number
// agree with the list's; otherwise the line says where it pointed.
// Anything else waits for a person. A place the links trial found map
// pins for (VKM's pages, Dec 21) is looked for once per pin, each pin's
// address a branch with its own street number. With --earlier, each line says what
// that run found, to compare.
//
// Then judge it: JUDGE_KIND=places npx tsx scripts/trial/judge.mts <google-trial>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined }
const linksTrial = flag('--links')
const earlierTrial = flag('--earlier')
const [readTrial, matchTrial, googleTrial] = args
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

/** Google's text search: up to twenty places, to choose among by what
 *  the list says. (The watches ask Find Place, Google's one best guess.) */
async function search(input: string): Promise<NonNullable<Found>[]> {
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(input)}&key=${key}`
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  const data = (await res.json()) as { status: string; error_message?: string; results?: { place_id: string; name?: string; formatted_address?: string; business_status?: string; types?: string[] }[] }
  if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') throw new Error(`${data.status} ${data.error_message ?? ''}`)
  return (data.results ?? []).map((c) => ({ placeId: c.place_id, name: c.name ?? '', address: c.formatted_address ?? '', status: c.business_status ?? '', types: c.types ?? [] }))
}

/** The website Google has for a place (Place Details, a second call). */
async function websiteOf(placeId: string): Promise<string> {
  const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=website&key=${key}`
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  const data = (await res.json()) as { result?: { website?: string } }
  return data.result?.website ?? ''
}
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }

/** What the links trial found for each place: the link it followed and
 *  the address it read there. */
function linksFor(item: string): Map<string, { kind: string; link: string; address?: string; branches?: string[] }> {
  const file = linksTrial ? path.resolve('trials', linksTrial, 'items', item, 'read-ours.json') : ''
  const out = new Map<string, { kind: string; link: string; address?: string; branches?: string[] }>()
  if (!file || !existsSync(file)) return out
  for (const entry of JSON.parse(readFileSync(file, 'utf8')).read as string[]) {
    const [head, ...rest] = entry.split('\n')
    const name = head.match(/^(.*) \([^()]*\) — before:/)?.[1]
    const linkLine = rest.find((l) => /^\s+[a-z →]+: https?:/.test(l))
    // A map pin line has its pages; the branches follow it.
    if (!name || !linkLine) continue
    const kind = linkLine.trim().split(':')[0]
    const link = (linkLine.match(/https?:\/\/[^\s]+/g) ?? []).slice(-1)[0] ?? ''
    // A page with no street gives its town: "no street address there (only “Lakewood, New Jersey”)".
    const address = rest.find((l) => /^\s+address there:/.test(l))?.replace(/^\s+address there:\s*/, '') ?? linkLine.match(/\(only “([^”]+)”\)/)?.[1]
    const branches = rest.find((l) => /^\s+branches there:/.test(l))?.replace(/^\s+branches there:\s*/, '').split(' | ').map((b) => b.replace(/, USA$/, ''))
    // A place the list names twice (a line per branch) has its pins on each.
    const was = out.get(name)
    out.set(name, branches ? { kind: kind === 'certificate' ? 'certificate' : 'map pin', link, branches: [...new Set([...(was?.branches ?? []), ...branches])] } : (was ?? { kind, link, address }))
  }
  return out
}

/** Each place's own Google Maps link and the place it opens (the links
 *  trial's maps-links.json). */
function mapsFor(item: string): Map<string, { link: string; place: NonNullable<Found> | null }> {
  const file = linksTrial ? path.resolve('trials', linksTrial, 'items', item, 'maps-links.json') : ''
  return new Map(file && existsSync(file) ? Object.entries(JSON.parse(readFileSync(file, 'utf8'))) : [])
}

/** For a match on the name alone, stricter than namesOverlap: every
 *  word of the list's name that says which place it is must be in
 *  Google's ("Tessler Catering" is not a place called "Catering", "Baked
 *  by Bracha" is not "Baked"). A word may be cut short ("Yehuda",
 *  "Yehudah") or a letter short ("Gotts", "Gots"); what the list puts in
 *  brackets is left out, and so are a web ending (".com") and a street it names ("NPGS Main St.",
 *  "Village Pizza Rt 9"); a word may be run into another ("JerkyJoy").
 *  "X dba Y" is either name. */
const PLAIN = new Set('the a an and of by at on in kosher llc inc co st rd ave blvd catering bakery bakers cafe café restaurant pizza grill market shop store deli'.split(' '))
const STREET = /\b(?:rt|rte|route)\.?\s*\d+\b|\b[a-z]+\s+(?:st|street|ave|avenue|rd|road|blvd|tpke|pike|hwy)\b\.?/gi
const words = (n: string) => n.replace(/\([^)]*\)/g, ' ').replace(/\.(?:com|net|org)\b/gi, ' ').replace(STREET, ' ').toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter((w) => w && !PLAIN.has(w))
/** One letter added or dropped ("Gotts", "Gots"). Not one changed:
 *  "Bakes" is not "Baked". */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) !== 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1)
}
function sameName(list: string, google: string): boolean {
  return list.split(/\s+d\/?b\/?a\s+/i).some((n) => sameOneName(n, google))
}
function sameOneName(list: string, google: string): boolean {
  const want = words(list)
  const have = words(google)
  const like = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a) || oneOff(a, b)))
  // Two or more words of one name, run together, as one word of the other.
  const runs = (ws: string[]) => ws.flatMap((_, i) => ws.slice(i + 1).map((__, k) => ({ from: i, to: i + k + 2, word: ws.slice(i, i + k + 2).join('') })))
  const inRun = (i: number) => runs(want).some((r) => r.from <= i && i < r.to && have.includes(r.word))
  const isRun = (w: string) => runs(have).some((r) => r.word === w)
  return want.length > 0 && want.every((w, i) => have.some((h) => like(w, h)) || inRun(i) || isRun(w))
}

const FOOD = /restaurant|bakery|cafe|meal_takeaway|meal_delivery|food|grocery|supermarket|store|bar/
/** A street number. Queens' "80-02" (up to three digits, a dash, two)
 *  and a map pin's "8002" are one; "4032-34" is a range, read as 4032. */
const number = (a: string) => {
  const m = a.match(/\b(\d+)(?:-(\d+))?[a-z]?\b/i)
  return !m ? null : m[2] && m[1].length <= 3 && m[2].length === 2 ? m[1] + m[2] : m[1]
}
/** The street's own word after the number: "3540 West Peterson Avenue"
 *  and "3542 W Peterson Ave" are both Peterson. */
const DIRECTION = new Set('n s e w north south east west'.split(' '))
const streetOf = (a: string) => (a.match(/\b\d+[a-z]?\s+([^,]+)/i)?.[1] ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !DIRECTION.has(w))[0] ?? null
/** A few doors off on the same side of the same street: lists and Google
 *  often number one building differently (Brodsky Center 349 and 345). */
function doorsOff(list: string, google: string): number | null {
  const a = Number(number(list)), b = Number(number(google))
  if (!a || !b || a === b || (a - b) % 2 !== 0 || Math.abs(a - b) > 10) return null
  return streetOf(list) && streetOf(list) === streetOf(google) ? b : null
}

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
  'keystone-k': { item: 'keystone-k', town: 'Philadelphia, PA' },
  'mekor-habracha': { item: 'mekor-habracha', town: 'Philadelphia, PA' },
  ikc: { item: 'ikc' },
  kcl: { item: 'kcl', town: 'Lakewood, NJ', sample: 30 },
}
const OTHERS = ['star-k', 'crc-establishments', 'ou-restaurants', 'lighthouse-kosher', 'vkm']
/** The area a list covers, for a line that names no town: lists of one
 *  area only. Star-K, cRc, OU and IKC certify everywhere, so none. */
//  Lighthouse is mostly Rhode Island but not only (Ahimsa, Al-Andalus are in
//  New York): "Rhode Island" sent those to a therapist and a mosque.
const AREA: Record<string, string> = { vkm: 'New York, NY' }
/** Towns a list's place may be in, when the list is one town's: KCL is
 *  Lakewood (the user, Dec 21); Google sometimes gives the town beside it. */
const STATES: Record<string, string> = { 'new jersey': 'NJ', 'new york': 'NY', pennsylvania: 'PA', maryland: 'MD', florida: 'FL', california: 'CA', illinois: 'IL', connecticut: 'CT', massachusetts: 'MA', ohio: 'OH', delaware: 'DE' }
/** "Lakewood, New Jersey" or "Lakewood, NJ" → NJ. */
const stateOf = (a: string) => a.match(/\b([A-Z]{2})\b/)?.[1] ?? Object.entries(STATES).find(([n]) => a.toLowerCase().includes(n))?.[1]
const TOWNS: Record<string, RegExp> = { kcl: /, (Lakewood|Toms River|Jackson|Howell|Brick)(?: Township)?, NJ\b/ }
const earlier = (item: string): Map<string, string> => {
  const file = earlierTrial ? path.resolve('trials', earlierTrial, 'items', item, 'read-ours.json') : ''
  if (!file || !existsSync(file)) return new Map()
  return new Map((JSON.parse(readFileSync(file, 'utf8')).read as string[]).map((l) => [l.split(' (')[0], l.split(' → ').slice(-1)[0].split('   [')[0]]))
}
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
  jobs.push({ item, agency: `${meta.shul}: a sample (${Math.min(SAMPLE, all.length)} of ${all.length})`, url: meta.url, places: spread(all, SAMPLE), town: AREA[item] })
}

for (const j of jobs) {
  console.log(`${j.agency}`)
  const lines: string[] = []
  const counts: Record<string, number> = {}
  const before = earlier(j.item)
  const links = linksFor(j.item)
  const maps = mapsFor(j.item)
  // A place with map pins is looked for at each pin, once each.
  const todo: { p: Place; pin?: string }[] = []
  const pinned = new Set<string>()
  for (const p of j.places) {
    const pins = links.get(p.name)?.branches ?? []
    if (!pins.length) todo.push({ p })
    for (const pin of pins) if (!pinned.has(`${p.name}|${pin}`)) { pinned.add(`${p.name}|${pin}`); todo.push({ p, pin }) }
  }
  for (const { p, pin } of todo) {
    const own = [p.address, p.city, p.state].filter(Boolean).join(', ')
    const link = links.get(p.name)
    // A map pin's street number, else the list's own, else the one its link gave.
    const fromLink = pin ?? (!number(p.address ?? '') && link?.address && number(link.address) ? link.address : '')
    // No street number anywhere, but its own page names a town ("Lakewood,
    // New Jersey" for Baked by Bracha, where the list's area was New York):
    // the page's town over the list's.
    const linkTown = !fromLink && !number(p.address ?? '') && link?.address && !number(link.address) ? link.address : ''
    const address = fromLink || linkTown || own
    // A town of its own, or only a street ("Amsterdam Ave"): add the area.
    const where = address && (p.city || /,/.test(address)) ? address : [address, j.town].filter(Boolean).join(', ')
    const want = number(fromLink || p.address || '')
    const website = link && /website/.test(link.kind) ? link.link : ''
    const state = linkTown ? stateOf(linkTown) : (p.state || j.town || '').match(/\b([A-Z]{2})\b\s*$/)?.[1]
    const inArea = (a: string) => (TOWNS[j.item] && !linkTown ? TOWNS[j.item].test(a) : state ? new RegExp(`, ${state} \\d{5}|, ${state},|, ${state}$`).test(a) : true)
    let g: Found = null
    let how = ''
    let found = 0
    let candidates: NonNullable<Found>[] = []
    // The list's own Google Maps link names Google's place outright; take
    // it when its name, area and street number agree with the list's.
    const mapped = pin ? null : maps.get(p.name)?.place
    let mapsNote = ''
    if (mapped) {
      const named = namesOverlap(mapped.name, p.name) || sameName(p.name, mapped.name)
      const off = want && number(mapped.address) !== want ? doorsOff(p.address ?? '', mapped.address) : null
      const numberOk = !want || number(mapped.address) === want || off !== null
      if (named && inArea(mapped.address) && numberOk) {
        g = mapped
        found = 1
        how = `its own Google Maps link${off !== null ? ` (${off}, the list says ${want})` : ''}`
      } else mapsNote = `   [its Google Maps link opens ${mapped.name}, ${mapped.address}: not taken, ${!named ? 'another name' : !inArea(mapped.address) ? 'another area' : 'another street number'}]`
    }
    if (!g) try {
      calls++
      // An address with nothing at it (Google's "street_address") is not a
      // place: Shevy's on Spring Garden matched one by its street number.
      const all = (await search([p.name, where].filter(Boolean).join(', '))).filter((c) => !c.types.some((t) => /^(street_address|route|premise|subpremise)$/.test(t)) || c.types.includes('establishment'))
      found = all.length
      candidates = all
      if (!all.length) how = 'Google couldn’t find it'
      else if (want) {
        g = all.find((c) => number(c.address) === want && namesOverlap(c.name, p.name)) ?? all.find((c) => number(c.address) === want) ?? null
        how = g ? `at the street number${fromLink ? ` its ${link!.kind} gave` : ''}` : ''
        if (!g) {
          // The same name a few doors off on the same street.
          const near = all.filter((c) => doorsOff(fromLink || p.address || '', c.address) && sameName(p.name, c.name))
          if (near.length === 1) { g = near[0]; how = `a few doors off (${number(g.address)}, the list says ${want})` }
          else how = `waits for a person: none of Google’s ${all.length} at ${want}`
        }
      } else {
        if (website) {
          for (const c of all.filter((c) => namesOverlap(c.name, p.name)).slice(0, 3)) {
            calls++
            if (host(await websiteOf(c.placeId)) === host(website)) { g = c; how = 'same website'; break }
          }
        }
        if (!g && website) how = 'waits for a person: none of Google’s has the website the list links'
        else if (!g) {
          const here = all.filter((c) => sameName(p.name, c.name) && inArea(c.address))
          if (here.length === 1) { g = here[0]; how = `by name, the only one in ${TOWNS[j.item] ? 'its town' : state ?? 'the area'}` }
          else how = here.length ? `waits for a person: ${here.length} by that name` : `waits for a person: none by that name in ${TOWNS[j.item] ? 'its town' : state ?? 'the area'}`
        }
      }
    } catch (err) {
      lines.push(`${p.name} (${where || 'no address'}) → Google failed: ${err instanceof Error ? err.message : err}`)
      continue
    }
    // A bottler, a wholesaler or a community centre isn't somewhere a
    // visitor buys food, and a list's words don't always say so: when
    // Google has no food kind for the place, a person decides.
    if (g && !g.types.some((t) => FOOD.test(t))) {
      candidates = [g]
      how = `waits for a person: Google calls it ${g.types.filter((t) => !/^(point_of_interest|establishment)$/.test(t)).slice(0, 2).join(', ') || 'a business'}, not somewhere to buy food`
      g = null
    }
    const v = g ? `${verdict({ ...p, address: fromLink || p.address }, g).replace(/ by name \(the list gives no street number\)/, '')}, ${how}` : how
    const head = g ? how.split(/[,:]/)[0].replace(/ its .* gave/, '') : how.split(/[,:]/)[0]
    counts[head] = (counts[head] ?? 0) + 1
    const facts = [p.store_type, p.food_type].filter(Boolean).join(', ')
    const was = before.get(p.name)
    // What a person would choose among.
    const choices = !g && found && candidates.length ? `   [Google offered: ${candidates.slice(0, 3).map((c) => `${c.name}, ${c.address}`).join('; ')}]` : ''
    const via = fromLink ? ` [address from its ${link!.kind}: ${fromLink}]` : linkTown ? ` [town from its ${link!.kind}: ${linkTown}]` : website ? ` [website ${website}]` : ''
    lines.push(`${p.name} (${where || 'no address'})${facts ? ` [${facts}]` : ''}${via} → Google (${found} found): ${g ? `${g.name}, ${g.address}` : '—'} → ${v}${choices}${mapsNote}${was && was !== v ? `   [before: ${was}]` : ''}`)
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
