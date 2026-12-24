// The kosher list trial, part 2 (Dec 21): does each Philly list's place
// find the right listing of ours? Matching, not reading, is where we
// expect mistakes: names are spelled differently ("Casa Borinqueña"),
// and chains have branches (Goldie ×4).
//
//   npx tsx scripts/trial/kosherMatch.mts <read-trial> <match-trial>
//
// Takes the places part 1 read (trials/<read-trial>/items/*/read-ours.json)
// and Philly's listings, read from live with the read-only key, and writes
// one judging page per list to trials/<match-trial>: each place on the
// list with the listing it matched (by address first, then name) or none,
// then our listings under that hechsher the list doesn't have. Reads only.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { readLiveWithReadKey } from '../liveReadKey.mjs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [readTrial, matchTrial] = process.argv.slice(2)
if (!readTrial || !matchTrial) {
  console.error('Usage: npx tsx scripts/trial/kosherMatch.mts <read-trial> <match-trial>')
  process.exit(1)
}
const { isHechsherField } = await import('../../src/lib/categories')

readLiveWithReadKey()
const db = createClient(process.env.PROD_SUPABASE_URL!, process.env.PROD_SUPABASE_READ_KEY!, { auth: { persistSession: false } })
const community = { id: 'philly' }
const { data: cats } = await db.from('category').select('id, fields').eq('community_id', community.id)
const hechsherKey = new Map<string, string>()
for (const c of cats ?? []) {
  const f = ((c.fields ?? []) as { key: string; type: string; holds?: string }[]).find((x) => isHechsherField(x as never))
  if (f) hechsherKey.set(c.id, f.key)
}
const { data: rows } = await db.from('resource').select('id, name, address, category, details, status').eq('community_id', community.id).eq('status', 'approved').in('category', [...hechsherKey.keys()])
// Store Type and Food Type by Philly's keys: the trial's shortcut, where a
// watch would find them by what the fields hold.
type Ours = { id: string; name: string; address: string; certs: string[]; storeType: string; foodType: string }
const ours: Ours[] = (rows ?? []).map((r) => {
  const v = (r.details as Record<string, unknown>)[hechsherKey.get(r.category)!]
  return { id: r.id, name: r.name, address: r.address ?? '', certs: (Array.isArray(v) ? v : v ? [v] : []).map(String), storeType: String((r.details as Record<string, unknown>).foodType ?? ''), foodType: String((r.details as Record<string, unknown>).t ?? '') }
})
console.log(`${ours.length} Philly listings on a page with a Hechsher field`)

const bare = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const STREET_WORDS = /^(n|s|e|w|north|south|east|west)$/
/** "302 Levering Mill Road" → "302 levering": the number and the street's
 *  first real word, which both lists and ours agree on far more than on
 *  "Rd." or "Road". */
function streetKey(a: string): string | null {
  // Only the street's own line: "2124 South St, Philadelphia" would
  // otherwise make its street Philadelphia.
  const line = a.split(',').find((part) => /\d/.test(part)) ?? ''
  const words = bare(line).split(' ')
  const at = words.findIndex((w) => /^\d+[a-z]?$/.test(w))
  if (at < 0) return null
  // "Route 73 S", "NJ-73", "US-1": the road's number is its name.
  const after = words.slice(at + 1)
  // "2124 South St": a street can be named South.
  const street = after.find((w) => !STREET_WORDS.test(w) && !/^(st|nd|rd|th|route|rt|nj|pa|us|hwy|highway|state)$/.test(w)) ?? after.find((w) => STREET_WORDS.test(w) && w.length > 1)
  return street ? `${words[at].replace(/[a-z]$/, '')} ${street}` : null
}
/** A name's words that say which place it is: not "the", "kosher", "inc". */
// Words that say what a place is, not which: "South", "Bakery" and "Grill"
// alone would make "Four Corners South" Southside's.
const nameWords = (n: string) =>
  bare(n.replace(/\(.*?\)/g, '').replace(/\s[-–]\s.*$/, '')).split(' ').map((w) => w.replace(/s$/, ''))
    .filter((w) => w.length > 1 && !/^(the|and|of|at|by|kosher|inc|llc|co|company|cafe|restaurant|bakery|bakeshop|grill|pizza|pizzeria|catering|market|deli|bar|kitchen|south|north|east|west|shop|food|foods|bistro|sushi|house|on|in)$/.test(w))
/** Every word that names one is in the other, whole. */
function sameName(a: string, b: string, atOneAddress = false): boolean {
  const x = nameWords(a), y = nameWords(b)
  // "House of Kosher" is all words that say what a place is.
  if (!x.length || !y.length) return bare(a) === bare(b)
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  // "Jerky Joy" isn't "Joy Cafe": most of the longer name has to be there
  // too, unless the two are already at one address ("Chalavita Kosher Dairy
  // Catering" and our "Chalavita").
  return (atOneAddress || short.length / long.length >= 0.6) && short.every((w) => long.includes(w))
}

type Place = { name: string; address?: string; city?: string; state?: string; agency?: string; store_type?: string; food_type?: string }
const LISTS: { item: string; agency: string; cert: RegExp; keep?: (p: Place) => boolean; ourCert: RegExp | null }[] = [
  { item: 'keystone-k', agency: 'Keystone-K', cert: /keystone/i, ourCert: /keystone/i },
  // Mekor names every agency in Center City; Philly's IKC places are kept here (the user, Dec 21).
  { item: 'mekor-habracha', agency: 'Mekor Habracha', cert: /./, ourCert: /\bikc\b/i },
  { item: 'kcl', agency: 'KCL', cert: /kcl/i, ourCert: /\bkcl\b/i },
  // IKC's own list, only its Pennsylvania places, as a cross-check on Mekor.
  { item: 'ikc', agency: 'IKC (own list, PA)', cert: /ikc/i, keep: (p) => /^(pa|pennsylvania)$/i.test((p.state ?? '').trim()) || /philadelphia/i.test(p.city ?? ''), ourCert: null },
]

const root = path.resolve('trials', matchTrial)
const out: Record<string, unknown>[] = []
for (const l of LISTS) {
  const file = path.resolve('trials', readTrial, 'items', l.item, 'read-ours.json')
  if (!existsSync(file)) {
    console.log(`${l.agency}: no reading`)
    continue
  }
  const places: Place[] = (JSON.parse(readFileSync(file, 'utf8')).places ?? []).filter((p: Place) => !l.keep || l.keep(p))
  const lines: string[] = []
  const matched = new Set<string>()
  let byAddress = 0, byName = 0, none = 0, unsure = 0
  const fresh: Place[] = []
  const facts = { agree: 0, differ: 0, oursEmpty: 0, listEmpty: 0 }
  /** What the list says of a field beside what our listing has. */
  const compare = (label: string, theirs: string | undefined, mine: string): string => {
    if (!theirs) return (facts.listEmpty++, '')
    if (!mine) return (facts.oursEmpty++, `${label}: list ${theirs}, ours empty`)
    // Ours can hold more than one choice (Restaurant and Catering).
    if (mine.toLowerCase().split(',').map((x) => x.trim()).includes(theirs.toLowerCase())) return (facts.agree++, `${label} agrees`)
    return (facts.differ++, `${label}: list ${theirs}, ours ${mine}`)
  }
  for (const p of places) {
    const where = [p.address, p.city].filter(Boolean).join(', ')
    const key = streetKey(p.address ?? '')
    const atAddress = key ? ours.filter((o) => streetKey(o.address) === key) : []
    // At one address, the one whose name agrees; else, if only one place is there, that one.
    let hit = atAddress.find((o) => sameName(o.name, p.name, true))
    let how = hit ? 'same address and name' : ''
    if (!hit && atAddress.length === 1) {
      hit = atAddress[0]
      how = 'same address, different name'
    }
    if (!hit) {
      const named = ours.filter((o) => sameName(o.name, p.name))
      if (named.length === 1) {
        hit = named[0]
        how = 'same name'
      }
      else if (named.length > 1) {
        unsure++
        lines.push(`${p.name} (${where || 'no address'}) → unsure: ${named.length} of ours have that name (${named.map((o) => o.address.split(',')[0]).join('; ')})`)
        continue
      }
    }
    if (hit) {
      matched.add(hit.id)
      if (how.startsWith('same address')) byAddress++
      else byName++
      const said = [compare('Food Type', p.food_type, hit.foodType), compare('Store Type', p.store_type, hit.storeType)].filter(Boolean).join('; ')
      lines.push(`${p.name} (${where || 'no address'}) → ours: ${hit.name} (${hit.address.split(',').slice(0, 2).join(',') || 'no address'}), ${how}${said ? `. ${said}` : ''}`)
    } else {
      none++
      lines.push(`${p.name} (${where || 'no address'}) → none of ours`)
      fresh.push(p)
    }
  }
  const notOnList = l.ourCert ? ours.filter((o) => o.certs.some((c) => l.ourCert!.test(c)) && !matched.has(o.id)) : []
  for (const o of notOnList) lines.push(`Ours, not on the list: ${o.name} (${o.address.split(',')[0] || 'no address'}), hechsher ${o.certs.join(', ')}`)
  const dir = path.join(root, 'items', l.item)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines }, null, 1))
  // The places we don't have, for the Google step (kosherGoogle.mts).
  writeFileSync(path.join(dir, 'new.json'), JSON.stringify(fresh, null, 1))
  const shot = path.resolve('trials', readTrial, 'items', l.item, 'shot.jpg')
  if (existsSync(shot)) writeFileSync(path.join(dir, 'shot.jpg'), readFileSync(shot))
  writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: `${l.agency}: matching`, url: JSON.parse(readFileSync(path.resolve('trials', readTrial, 'items', l.item, 'meta.json'), 'utf8')).url }, null, 1))
  const row = { agency: l.agency, places: places.length, byAddress, byName, unsure, none, oursNotOnList: notOnList.length, facts }
  console.log(row)
  out.push(row)
}
writeFileSync(path.join(root, 'summary.json'), JSON.stringify(out, null, 1))
