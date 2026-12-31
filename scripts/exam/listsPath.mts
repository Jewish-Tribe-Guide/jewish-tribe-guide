// The list exam from the list to what an admin is asked (docs/design.md,
// Dec 31): a certifier's saved page run through the site's own code for a
// list an admin gives (runPlaceListWatch), and its drafts held against an
// answer key a person wrote from the page before the first run.
//
//   npx tsx scripts/exam/listsPath.mts           every list that isn't set aside
//   npx tsx scripts/exam/listsPath.mts detroit   those whose id has it
//   npx tsx scripts/exam/listsPath.mts --aside   the set-aside ones, and only they
//
// A set-aside list is never fixed against: run it at the end, and once it
// has been looked into it is an ordinary one.
//
// Marks, by the three rules (src/lib/listRules.ts):
//   1. lost: a place of the key that is neither drafted nor named;
//   2. wrong place: a draft at another address than the key's, not asked;
//   3. condition dropped: one the key says has a condition, with none on it;
//   uncertified: one with no certifier, on a certifier's list;
//   and wrong: a draft for nothing on the key, or for a place that isn't one
//   to go to, with no question asked of it.
// Not counted against it, and said: a place named as not found.
//
// The AI reads afresh each run. Google's and the web's answers are saved the
// first time (exam/lists/path/<id>.answers.json) and used after, so a run
// differs only by the reading and our code. Asks the AI; Google only for
// what isn't saved; no database. exam/lists/path is git-ignored: other
// people's pages, and Google's answers.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (/supabase/.test(target)) throw new Error(`Exam: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}

/** go: somewhere to go. cond: that, with a condition the list gives. out:
 *  not somewhere to go. either: a judgement (an institution's own). */
type Answer = { name: string; street?: string; is: 'go' | 'cond' | 'out' | 'either' }
type Case = { id: string; aside: boolean; url: string; city: string; region: string; center: { lat: number; lng: number }; body: string; key: Answer[] }

const { runPlaceListWatch } = await import('../../src/lib/placeListRun')
const { draftReach } = await import('../../src/lib/placeDraftRun')
const { fetchPublic, htmlToText } = await import('../../src/lib/menuReader')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { pageTitle } = await import('../../src/lib/placeDraftGiven')
const { readListOwner } = await import('../../src/lib/pageIsList')
const { withCertifier } = await import('../../src/lib/placeListDraft')
const { doorsOff, sameSpot, sharesName, streetNumber } = await import('../../src/lib/placeMatch')
const { saysItsCondition } = await import('../../src/lib/listRules')
type Draft = import('../../src/lib/placeDraftRun').DraftSubmission
type Category = import('../../src/lib/categories').CategoryConfig

const dir = path.resolve('exam', 'lists', 'path')
const args = process.argv.slice(2)
const aside = args.includes('--aside')
const only = args.find((a) => !a.startsWith('--'))
const pages = JSON.parse(readFileSync(path.join(dir, '_pages.json'), 'utf8')) as Category[]
const cases = readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_') && !f.endsWith('.answers.json')).map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as Case).filter((c) => (only ? c.id.includes(only) : c.aside === aside))

const letters = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/\bthe\b/g, '').replace(/[^a-z0-9]+/g, '')
const alike = (a: string, b: string) => { const [x, y] = [letters(a), letters(b)]; return x === y || (Math.min(x.length, y.length) >= 5 && (x.includes(y) || y.includes(x) || x.slice(0, 8) === y.slice(0, 8))) || (own(a)[0] === own(b)[0] && own(a).length > 1 && own(a).every((w) => own(b).includes(w))) }
const own = (s: string) => s.normalize('NFD').replace(/[̀-ͯ’']/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !['the', 'kosher', 'and'].includes(w))
// A few doors along the same street is how a list and Google number one building.
const apart = (a = '', b = '') => !!streetNumber(a) && !!streetNumber(b) && !sameSpot(a, b) && doorsOff(a, b) === null && doorsOff(b, a) === null

const total = { places: 0, drafted: 0, named: 0, lost: 0, wrongPlace: 0, dropped: 0, conds: 0, wrong: 0, asked: 0, uncertified: 0 }
async function run(c: Case) {
  const file = path.join(dir, `${c.id}.answers.json`)
  const saved: Record<string, unknown> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  let asked = 0
  const kept = <A extends unknown[], R>(kind: string, ask: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
    const k = `${kind}:${a.join('|')}`
    if (!(k in saved)) { asked++; saved[k] = (await ask(...a).catch(() => null)) ?? null }
    return structuredClone(saved[k]) as R
  }
  const text = htmlToText(c.body)
  const community = { region: c.region, name: c.city, timezone: 'America/New_York', mapCenter: c.center } as never
  const real = draftReach(apiKey!, community)
  const who = (await readListOwner(`${pageTitle(c.body)}\n${text}`, { apiKey: apiKey! }).catch(() => null)) ?? pageTitle(c.body)
  const more = withCertifier(pages, who)
  const categories = pages.map((p) => more.find((m) => m.category.id === p.id)?.category ?? p)
  const drafts: Draft[] = []
  const out = await runPlaceListWatch({ communityId: c.id, url: c.url, label: who, pageHash: null }, undefined, {
    full: true,
    // The site's own time limit isn't what is marked here.
    now: () => 0,
    apiKey,
    reach: {
      open: async () => ({ url: c.url, body: c.body }),
      listBehind: async () => null,
      guide: async () => ({ community, categories, rows: [], pending: [], earlier: [] }),
      drafting: () => ({
        ...real,
        search: kept('search', real.search),
        place: kept('place', real.place),
        follow: kept('follow', real.follow),
        findSite: real.findSite && kept('site', real.findSite),
        // Plain requests: a site only a browser opens reads as one that wouldn't.
        open: kept('open', async (u: string) => { const p = await fetchPublic(u, { headers: WATCH_FETCH_HEADERS }); return p?.type === 'html' ? { url: p.url, body: p.body.slice(0, 200_000) } : null }),
        short: async () => ({ short: '', from: '', foodType: '', foodTypeQuote: '', foodTypeSaid: '' }),
      }),
      fileNew: async (_c, d) => void drafts.push(d),
      confirm: async () => 0,
      reportLost: () => {},
    },
  })
  await real.close?.()
  if (asked) writeFileSync(file, JSON.stringify(saved))
  const list = ('check' in out && out.check && 'list' in out.check ? out.check.list : null) as Record<string, string[] | undefined> | null
  const names = ['notFound', 'notToGo', 'lapsed', 'together', 'lost'].flatMap((k) => list?.[k] ?? [])
  const bySite = list?.lost ?? []
  const entry = (d: Draft) => d.draft.sources.kosherCert?.quote ?? ''
  /** The key's place a draft is of: at its address, else by its name (Google's, or the list's own). */
  const answerOf = (d: Draft) => c.key.find((k) => letters(k.name) === letters(d.name) && !(k.street && apart(k.street, d.address))) ?? c.key.find((k) => !!k.street && !!d.address && !!streetNumber(k.street) && streetNumber(k.street) === streetNumber(d.address) && sharesName(k.name, d.name)) ?? c.key.find((k) => k.street && d.address && !apart(k.street, d.address) && alike(k.name, d.name)) ?? c.key.find((k) => alike(k.name, d.name) && !(k.street && apart(k.street, d.address))) ?? c.key.find((k) => !!k.street && !!d.address && !!streetNumber(k.street) && sameSpot(k.street, d.address) && sharesName(k.name, d.name)) ?? c.key.find((k) => !!k.street && !!d.address && !!streetNumber(k.street) && sameSpot(k.street, d.address)) ?? c.key.find((k) => alike(k.name, d.name))
  const front = (d: Draft) => d.draft.look.filter((l) => l.kind === 'doubt')
  const say: string[] = []
  const met = new Set<Answer>()
  let [drafted, named, lost, wrongPlace, dropped, conds, wrong] = [0, 0, 0, 0, 0, 0, 0]
  for (const d of drafts) {
    const k = answerOf(d)
    if (k) met.add(k)
    const q = front(d)
    if (!k && !q.some((l) => l.key === 'place' || l.key === 'kind')) { wrong++; say.push(`WRONG, on no key: ${d.name}, ${d.address}`) }
    else if (k?.is === 'out' && !q.some((l) => l.key === 'kind')) { wrong++; say.push(`WRONG, not somewhere to go: ${d.name}`) }
    if (k?.street && apart(k.street, d.address) && !q.some((l) => l.key === 'place' || l.key === 'address')) { wrongPlace++; say.push(`WRONG PLACE: ${k.name}, ${k.street} → ${d.name}, ${d.address}`) }
    if (k?.is === 'cond') {
      conds++
      if (!saysItsCondition({ all_kosher: false, notes: '' }, d, categories.find((x) => x.id === d.category)!)) { dropped++; say.push(`CONDITION DROPPED: ${d.name} | list: ${entry(d).slice(0, 120)}`) }
    }
  }
  const places = c.key.filter((k) => k.is === 'go' || k.is === 'cond')
  for (const k of c.key) {
    if (met.has(k)) { if (places.includes(k)) drafted++; continue }
    if (names.some((n) => alike(n, k.name))) { if (places.includes(k)) { named++; say.push(`   named, not drafted: ${k.name}${k.street ? `, ${k.street}` : ''}`) } continue }
    lost++
    say.push(`LOST: ${k.name}${k.street ? `, ${k.street}` : ''}${k.is === 'out' ? ' (not somewhere to go, and not named)' : ''}`)
  }
  if (bySite.length) say.push(`   the site itself says it lost: ${bySite.join(' ; ')}`)
  const bare = drafts.filter((d) => !d.details.kosherCert)
  total.uncertified += bare.length
  if (bare.length) say.push(`NO CERTIFIER on ${bare.length}: ${bare.slice(0, 4).map((d) => `${d.name} (${d.draft.look.find((l) => l.key === 'kosherCert')?.why ?? 'nothing said'})`).join(' ; ')}`)
  const withAsk = drafts.filter((d) => front(d).length).length
  Object.entries({ places: places.length, drafted, named, lost, wrongPlace, dropped, conds, wrong, asked: withAsk }).forEach(([k, v]) => { total[k as keyof typeof total] += v })
  console.log(`\n${c.id} (${who}): ${places.length} places; ${drafted} drafted, ${named} named; LOST ${lost}; wrong place ${wrongPlace}; conditions dropped ${dropped} of ${conds}; wrong ${wrong}${out.ok ? '' : ` | ${out.error}`}${asked ? ` | ${asked} new answers saved` : ''}`)
  for (const l of say) console.log(`   ${l}`)
}
await Promise.all(cases.map((c) => run(c).catch((e) => { total.lost++; console.log(`\n${c.id}: FAILED ${e?.stack?.split('\n').slice(0, 3).join(' ') ?? e}`) })))
console.log(`\nlists, the whole path${aside ? ', SET ASIDE' : ''}: ${total.places} places on ${cases.length} lists; ${total.drafted} drafted, ${total.named} named as not found; rule 1, lost ${total.lost}; rule 2, wrong place ${total.wrongPlace}; rule 3, conditions dropped ${total.dropped} of ${total.conds}; no certifier ${total.uncertified}; wrong ${total.wrong}`)
process.exit(0)
