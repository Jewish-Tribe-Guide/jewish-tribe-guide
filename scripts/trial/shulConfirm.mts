// The shul sources trial's second step (Dec 22): a list only says a shul
// may exist; Google and the shul's own website say whether it does (the
// user: "have the website be the decider of whether this place still
// functions… We can also have google help confirm").
//
//   npx tsx scripts/trial/shulConfirm.mts <sources-trial> <confirm-trial>
//
// For each place the sources trial found that the guide doesn't have and
// that two or more sources name: Google's place for it (taken only when
// it is a place of worship at that address or of that name, and open),
// then its website (Google's, else a list's), opened to see it answers.
// The confirmed ones are written as shuls.json, for fresh.mts to read
// their minyan times. Reads only. Then judge it:
// JUDGE_KIND=places npx tsx scripts/trial/judge.mts <confirm-trial>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const googleKey = process.env.GOOGLE_MAPS_SERVER_KEY
const [sourcesTrial, name] = process.argv.slice(2)
if (!sourcesTrial || !name || !googleKey) {
  console.error('Usage: npx tsx scripts/trial/shulConfirm.mts <sources-trial> <confirm-trial>; needs GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { choosePlace, sameName, streetNumber } = await import('../../src/lib/placeMatch')
type GooglePlace = import('../../src/lib/placeMatch').GooglePlace
type Accept = import('../../src/lib/placeMatch').Accept
const { load } = await import('./finder')
const { pageRenderer } = await import('../../src/lib/renderPage')

type Shul = { source: string; name: string; address: string; lat: number | null; lng: number | null; website?: string; note?: string }
const places = (JSON.parse(readFileSync(path.resolve('trials', sourcesTrial, 'places.json'), 'utf8')) as Shul[][]).filter((p) => !p.some((s) => s.source === 'ours') && new Set(p.map((s) => s.source)).size >= 2)

let calls = 0
/** Where Google puts each place it returned, by its id. */
const points = new Map<string, { lat: number; lng: number }>()
const miles = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}
/** Within two miles of where the lists put it: a name alone matched Keter
 *  Torah in Cherry Hill to the one in Teaneck. */
const nearby = (g: GooglePlace, p: Shul[]) => {
  const at = points.get(g.placeId)
  return !!at && p.some((s) => s.lat !== null && s.lng !== null && miles(s.lat, s.lng, at.lat, at.lng) <= 2)
}
async function search(q: string, at: Shul): Promise<GooglePlace[]> {
  calls++
  // Pointed at where the lists put it, so Google looks there first.
  const bias = at.lat !== null && at.lng !== null ? `&location=${at.lat},${at.lng}&radius=3000` : ''
  const d = (await (await fetch(`https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(q)}${bias}&key=${googleKey}`, { signal: AbortSignal.timeout(15_000) })).json()) as { results?: { place_id: string; name?: string; formatted_address?: string; business_status?: string; types?: string[]; geometry?: { location?: { lat: number; lng: number } } }[] }
  for (const c of d.results ?? []) if (c.geometry?.location) points.set(c.place_id, c.geometry.location)
  return (d.results ?? []).map((c) => ({ placeId: c.place_id, name: c.name ?? '', address: c.formatted_address ?? '', status: c.business_status ?? '', types: c.types ?? [] }))
}
async function websiteOf(id: string): Promise<string> {
  calls++
  return ((await (await fetch(`https://maps.googleapis.com/maps/api/place/details/json?place_id=${id}&fields=website&key=${googleKey}`)).json()) as { result?: { website?: string } }).result?.website ?? ''
}
/** A shul: Google calls it a synagogue or a place of worship. */
const shulPlace: Accept = (_l, g) => (g.types.some((t) => t === 'synagogue' || t === 'place_of_worship') ? null : `Google calls it ${g.types.filter((t) => !/^(point_of_interest|establishment)$/.test(t)).slice(0, 2).join(', ') || 'a business'}, not a place of worship`)

const root = path.resolve('trials', name)
mkdirSync(path.join(root, 'items'), { recursive: true })
const renderer = pageRenderer()
const lines: string[] = []
const shuls: { shul: string; website: string; timezone: string }[] = []
const tally: Record<string, number> = {}
const count = (k: string) => (tally[k] = (tally[k] ?? 0) + 1)
const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase())
for (const p of places) {
  // The entry with a street address names it best for Google.
  const best = p.find((s) => s.source === 'Google') ?? p.find((s) => streetNumber(s.address)) ?? p[0]
  const withStreet = p.find((s) => streetNumber(s.address)) ?? best
  const from = [...new Set(p.map((s) => s.source))].join(', ')
  const movement = [...new Set(p.flatMap((s) => (s.note?.match(/movement: ([^,;]+)/) ? [s.note.match(/movement: ([^,;]+)/)![1]] : [])))].join(' / ')
  const found = await search(`${best.name}, ${withStreet.address}`, best).catch(() => [] as GooglePlace[])
  // A match on the street number where a list gives one; else on the name,
  // which Google was asked for where the lists put it.
  const c = choosePlace({ name: best.name, address: streetNumber(withStreet.address) ? withStreet.address : '' }, found, { inArea: () => true, areaKnown: true, areaLabel: 'that area', accept: shulPlace })
  const g = c.place ?? (c.how.startsWith('waits for a person: none') ? found.find((f) => nearby(f, p) && p.some((s) => sameName(s.name, f.name) || sameName(f.name, s.name)) && shulPlace({ name: '', address: '' }, f) === null && f.status !== 'CLOSED_PERMANENTLY') ?? null : null)
  const far = !!g && p.some((s) => s.lat !== null) && !nearby(g, p)
  let line = `${title(best.name)} (${withStreet.address}) · in: ${from}${movement ? ` · movement by its lists: ${movement}` : ''}\n   → Google: ${g ? `${g.name}, ${g.address}${g.status === 'CLOSED_TEMPORARILY' ? ' (temporarily closed)' : ''} → ${c.place ? c.how : 'by name, where the lists put it'}` : `— → ${c.how}`}`
  if (!g || far) {
    count('not confirmed on Google')
    lines.push(far ? `${line}\n   → not taken: more than two miles from where its lists put it` : line)
    continue
  }
  const listed = p.map((s) => s.website).find(Boolean) ?? ''
  const site = (await websiteOf(g.placeId).catch(() => '')) || listed
  if (!site) {
    count('on Google, no website')
    lines.push(`${line}\n   → website: none on Google or its lists`)
    continue
  }
  const home = await load(site, renderer.render ?? null).catch(() => null)
  if (!home) {
    count('on Google, website didn’t answer')
    lines.push(`${line}\n   → website: ${site} didn’t answer`)
    continue
  }
  count('confirmed: on Google, website answers')
  line += `\n   → website: ${site} answers`
  lines.push(line)
  shuls.push({ shul: title(best.name), website: site, timezone: 'America/New_York' })
}
await renderer.close()
const dir = path.join(root, 'items', '01-confirm')
mkdirSync(dir, { recursive: true })
writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines }, null, 1))
writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: `Shuls two or more sources name, not in the guide: ${places.length}`, url: '' }, null, 1))
writeFileSync(path.join(root, 'shuls.json'), JSON.stringify(shuls, null, 1))
writeFileSync(path.join(root, 'summary.json'), JSON.stringify({ places: places.length, ...tally, googleCalls: calls }, null, 1))
console.log(tally, `${calls} Google calls`)
