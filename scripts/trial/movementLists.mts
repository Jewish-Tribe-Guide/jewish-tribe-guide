// The movements' own lists trial (Dec 23): can a movement's list of its
// member shuls say a shul's denomination when the shul's own site doesn't?
// The user, Dec 23: "I'd love to remove the silence if possible", then
// "Yes, that order" (the name and link rules first, then this).
//
//   npx tsx scripts/trial/movementLists.mts <trial-name>
//
// One list is read: the Orthodox Union's Synagogue Finder
// (ou.org/synagogue-finder), by the same public, keyless request its own
// page makes, a state at a time. The Reform and Conservative directories
// (urj.org, uscj.org) answer with a bot check, which we don't go around;
// a Young Israel says so in its name; Reconstructionist shuls nearly all
// say so on their sites. Only a shul's name, street, town, website and
// movement are kept: never the people the list names.
//
// Each shul of the three judged sets (the guide's own, and both set-aside
// batches) is looked for in its state's list, by website first, then by
// name. Reads public pages only; no database, no AI.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/movementLists.mts <trial-name>')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

type Listed = { name: string; street: string; city: string; state: string; website: string; movement: string }
const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0].toLowerCase()
/** A name down to the words that tell shuls apart. */
const core = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !['congregation', 'cong', 'synagogue', 'shul', 'temple', 'the', 'of', 'and', 'kehilla', 'kehillah', 'community', 'center', 'jewish', 'inc'].includes(w))
const sameName = (a: string, b: string) => {
  const x = core(a)
  const y = new Set(core(b))
  if (x.length < 2 || y.size < 2) return false
  const shared = x.filter((w) => y.has(w)).length
  return shared >= 2 && shared >= Math.min(x.length, y.size)
}

async function ouState(state: string): Promise<Listed[]> {
  const out: Listed[] = []
  for (let page = 1; page < 40; page++) {
    const res = await fetch(`https://schools-api.ouapis.org/public/community-resource?page=${page}&limit=100&order=id&direction=asc&name=&state=${state}&city=&type=&zip=0`, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) break
    const body = (await res.json()) as { count?: number; results?: Record<string, unknown>[] }
    const rows = body.results ?? []
    for (const r of rows) {
      if (r.type !== 'synagogue' || r.is_active === false) continue
      out.push({ name: String(r.name ?? ''), street: String(r.Street ?? ''), city: String(r.City ?? ''), state: String(r.State ?? ''), website: String(r.website ?? ''), movement: String(r.movement ?? '') })
    }
    if (rows.length < 100) break
    await new Promise((r) => setTimeout(r, 500))
  }
  return out
}

// The shuls: each judged set, with the state its city is in and what the
// judge says its movement is.
const STATE: Record<string, string> = { Cleveland: 'OH', Boston: 'MA', Detroit: 'MI', Chicago: 'IL', Miami: 'FL', 'St. Louis': 'MO' }
type Shul = { set: string; name: string; website: string; state: string; truth: string | null | undefined; read: string }
const shuls: Shul[] = []
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const truthOf = (file: string) => (existsSync(file) ? Object.fromEntries((JSON.parse(readFileSync(file, 'utf8')) as { id: string; truth: { denomination: string | null } }[]).map((c) => [c.id, c.truth.denomination])) : {})
const sets: { set: string; reads: string; shuls?: string; truth: Record<string, string | null> }[] = [
  { set: 'the guide’s own', reads: '2026-12-23-nusach-links-tuned', truth: truthOf('exam/denomination/cases-tuned.json') },
  { set: 'set-aside 1', reads: '2026-12-23-nusach-links-sa1', shuls: '2026-12-22-set-aside', truth: truthOf('exam/denomination/cases-set-aside.json') },
  { set: 'set-aside 2', reads: '2026-12-23-nusach-links-sa2', shuls: '2026-12-23-set-aside-2', truth: existsSync('trials/2026-12-23-nusach-links-sa2/truth.json') ? Object.fromEntries(Object.entries(JSON.parse(readFileSync('trials/2026-12-23-nusach-links-sa2/truth.json', 'utf8')) as Record<string, { denomination: string | null }>).map(([k, v]) => [k, v.denomination])) : {} },
]
for (const s of sets) {
  const items = path.join('trials', s.reads, 'items')
  if (!existsSync(items)) continue
  const given = s.shuls ? (JSON.parse(readFileSync(path.join('trials', s.shuls, 'shuls.json'), 'utf8')) as { shul: string; website: string; city: string }[]) : []
  for (const id of readdirSync(items)) {
    const meta = JSON.parse(readFileSync(path.join(items, id, 'meta.json'), 'utf8')) as { shul: string; url: string }
    const read = (JSON.parse(readFileSync(path.join(items, id, 'read-ours.json'), 'utf8')) as { read: string[] }).read[0] ?? ''
    const g = given.find((x) => `set-aside-${slug(x.shul)}` === id)
    shuls.push({ set: s.set, name: g?.shul ?? meta.shul.split(',')[0], website: meta.url, state: g ? STATE[g.city] : 'PA', truth: s.truth[id], read: read.replace(/^Denomination: /, '').split(' · ')[0] })
  }
}

const lists = new Map<string, Listed[]>()
for (const st of new Set(shuls.map((s) => s.state))) {
  lists.set(st, await ouState(st))
  console.log(`${st}: ${lists.get(st)!.length} synagogues on the OU's list`)
}
const root = path.resolve('trials', name)
mkdirSync(root, { recursive: true })
writeFileSync(path.join(root, 'lists.json'), JSON.stringify(Object.fromEntries(lists), null, 1))

const lines: string[] = []
const tally = { shuls: 0, onList: 0, filled: 0, filledRight: 0, filledWrong: 0, agree: 0, differ: 0, stillSilent: 0 }
for (const s of shuls) {
  tally.shuls++
  const list = lists.get(s.state) ?? []
  const h = s.website ? host(s.website) : ''
  const hit = list.find((l) => l.website && host(l.website) === h) ?? list.find((l) => sameName(l.name, s.name))
  const how = hit ? (hit.website && host(hit.website) === h ? 'by website' : 'by name') : ''
  const silent = !s.read || /doesn’t say|couldn’t be read|no website/.test(s.read)
  const says = hit ? 'Orthodox' : ''
  if (hit) tally.onList++
  if (hit && silent) {
    tally.filled++
    if (s.truth && s.truth.toLowerCase() === 'orthodox') tally.filledRight++
    else if (s.truth !== null && s.truth !== undefined) tally.filledWrong++
  } else if (hit && !silent) {
    if (s.read === says) tally.agree++
    else tally.differ++
  } else if (silent) tally.stillSilent++
  lines.push(`${s.set} · ${s.name} [${s.truth ?? '?'}] · site: ${silent ? 'silent' : s.read} · OU list: ${hit ? `${hit.name}, ${hit.city} (${how}; the list's movement: ${hit.movement || 'none'})` : 'not on it'}`)
}
writeFileSync(path.join(root, 'lines.json'), JSON.stringify(lines, null, 1))
writeFileSync(path.join(root, 'summary.json'), JSON.stringify(tally, null, 1))
for (const l of lines) console.log(l)
console.log(JSON.stringify(tally, null, 1))
