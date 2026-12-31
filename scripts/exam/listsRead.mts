// The list exam, its third part (Dec 26): the reading itself. Today's
// list reader (readPlaceListTwice, the AI's rows checked against the
// page's own words) run over saved lists, and marked against the places
// each list is known to name.
//
//   npx tsx scripts/exam/listsRead.mts save      save Washington's list as a case again, with its answer key
//   npx tsx scripts/exam/listsRead.mts [part]    read every case (or those whose id has `part`)
//
// A case (exam/lists/pages/<id>.json) is the list's words as they were
// saved, and the names it is known to have, from something other than the
// reader being marked: for Keystone-K's, Mekor Habracha's and KCL's, the
// parse of the page by the code once written for each (no AI; saved Dec
// 27, the code deleted Dec 30, so those three cases are kept and not made
// again); for Washington's directory, the entries its page lays out. So a run measures
// the AI's reading against the page, and says how many names it got, how
// many it lacks, and how many it gives that the key doesn't have.
//
// The first part asks what a page is (lists.mts). This one is the one to
// run before changing what the reader is asked.
//
// The saved pages are other people's, so exam/lists/pages/ is git-ignored:
// the cases are on the machine that saved them. Asks the AI; no Google,
// no database.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (/supabase|googleapis/.test(target)) throw new Error(`Exam: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

type Case = { id: string; who: string; url: string; savedAt: string; text: string; names: string[]; key: string }
const dir = path.resolve('exam', 'lists', 'pages')
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}
const same = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, '')

if (process.argv[2] === 'save') {
  const { fetchPublic, htmlToText } = await import('../../src/lib/menuReader')
  const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
  const html = async (url: string) => {
    const page = await fetchPublic(url, { headers: WATCH_FETCH_HEADERS })
    if (!page || page.type !== 'html') throw new Error(`${url} didn’t open`)
    return page.body
  }
  mkdirSync(dir, { recursive: true })
  const savedAt = new Date().toISOString()
  const put = (c: Omit<Case, 'savedAt'>) => {
    writeFileSync(path.join(dir, `${c.id}.json`), `${JSON.stringify({ ...c, savedAt }, null, 1)}\n`)
    console.log(`${c.id}: ${c.names.length} names in its key (${c.key}), ${c.text.length} characters`)
  }
  // Keystone-K's, Mekor Habracha's and KCL's cases were saved on Dec 27 with
  // keys from the parsers then written for their pages. Those parsers are
  // deleted (Dec 30), so these three are kept as saved and not saved again:
  // a new case for one needs its names written out by a person.
  for (const id of ['keystone-k', 'mekor', 'kcl']) console.log(existsSync(path.join(dir, `${id}.json`)) ? `${id}: kept as saved` : `${id}: no saved case here, and none can be made by code now`)
  // Washington's directory lays each entry out as its name, then a line that
  // starts with its kind and says the name again.
  const dcUrl = 'https://vaadgw.org/directory'
  const dc = htmlToText(await html(dcUrl))
  const KIND = /^(Restaurants|Bakeries|Caterers|Supermarkets|Hotels & Other)\b/
  const lines = dc.split('\n').map((l) => l.trim()).filter(Boolean)
  const laid = lines.flatMap((l, i) => (i > 0 && KIND.test(l) && !KIND.test(lines[i - 1]) ? [lines[i - 1]] : []))
  put({ id: 'washington', who: 'Vaad HaRabanim of Greater Washington', url: dcUrl, text: dc, names: [...new Set(laid)], key: 'the page’s own layout' })
  process.exit(0)
}

if (!existsSync(dir) || !readdirSync(dir).length) {
  console.error('No cases in exam/lists/pages. Save them: npx tsx scripts/exam/listsRead.mts save')
  process.exit(1)
}
const { readPlaceListTwice } = await import('../../src/lib/placeListRead')
// Which rows aren't somewhere to go, judged (exam/lists/pages/_not-to-go.json).
type Marks = Record<string, { not: string[]; unsure: string[]; ask?: string[] } | string>
const marksFile = path.join(dir, '_not-to-go.json')
const marks: Marks = existsSync(marksFile) ? JSON.parse(readFileSync(marksFile, 'utf8')) : {}
const visit = { not: 0, notOut: 0, wronglyOut: 0, go: 0, ask: 0, asked: 0, askedWrongly: 0 }
const only = process.argv[2]
const total = { key: 0, got: 0, extra: 0, whole: 0, cases: 0 }
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort()) {
  const c = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as Case
  if (only && !c.id.includes(only)) continue
  const t = Date.now()
  const read = await readPlaceListTwice(c.who, c.url, c.text, { apiKey })
  const got = new Set(read.places.map((p) => same(p.name)))
  const key = new Set(c.names.map(same))
  // A name the key has within a longer one the reader gave, or the other way, is the same row.
  const near = (a: string, set: Set<string>) => set.has(a) || [...set].some((b) => Math.min(a.length, b.length) >= 6 && (a.startsWith(b) || b.startsWith(a)))
  const lacking = c.names.filter((n) => !near(same(n), got))
  const extra = read.places.filter((p) => !near(same(p.name), key)).map((p) => p.name)
  total.cases++
  total.key += key.size
  total.got += c.names.length - lacking.length
  total.extra += extra.length
  total.whole += read.whole ? 1 : 0
  console.log(`\n${c.id} (saved ${c.savedAt.slice(0, 10)}; key: ${c.key}): ${c.names.length - lacking.length} of ${c.names.length} names read; ${extra.length} the key doesn’t have; whole: ${read.whole}; ${Math.round((Date.now() - t) / 1000)}s`)
  if (lacking.length) console.log(`   lacking: ${lacking.slice(0, 12).join(' ; ')}${lacking.length > 12 ? ` … and ${lacking.length - 12} more` : ''}`)
  if (extra.length) console.log(`   not in the key: ${extra.slice(0, 12).join(' ; ')}${extra.length > 12 ? ` … and ${extra.length - 12} more` : ''}`)
  // Given no certifier: its page doesn't say its owner certifies it (listGuide.ts).
  const said = read.places.filter((p) => p.unsaid).map((p) => p.name)
  const should = (marks[c.id] as { unsaid?: string[] } | undefined)?.unsaid ?? []
  const has = (n: string, l: string[]) => near(same(n), new Set(l.map(same)))
  const missed = should.filter((n) => !has(n, said))
  const wrongly = said.filter((n) => !has(n, should))
  if (said.length || should.length) console.log(`   given no certifier, as the page doesn’t say: ${should.length - missed.length} of ${should.length}${missed.length ? ` (missed: ${missed.join(' ; ')})` : ''}; by mistake: ${wrongly.length}${wrongly.length ? ` (${wrongly.join(' ; ')})` : ''}`)
  // Not a place to go: what the reading itself leaves out, beside the marks.
  const m = marks[c.id]
  if (m && typeof m !== 'string') {
    const out = read.leftOutNames ?? []
    const isOut = (n: string) => near(same(n), new Set(out.map(same)))
    const marked = (n: string, list: string[]) => near(same(n), new Set(list.map(same)))
    const caught = m.not.filter(isOut)
    const wrongly = out.filter((n) => !marked(n, m.not) && !marked(n, m.unsure))
    visit.not += m.not.length
    visit.notOut += caught.length
    visit.wronglyOut += wrongly.length
    visit.go += c.names.filter((n) => !marked(n, m.not) && !marked(n, m.unsure)).length
    console.log(`   not places to go: ${caught.length} of ${m.not.length} left out${m.not.length > caught.length ? ` (kept: ${m.not.filter((n) => !isOut(n)).join(' ; ')})` : ''}; places to go left out by mistake: ${wrongly.length}${wrongly.length ? ` (${wrongly.join(' ; ')})` : ''}`)
    // An institution's own dining hall: the draft asks the admin.
    const hosted = read.places.filter((p) => p.host?.trim())
    const ask = m.ask ?? []
    const asked = ask.filter((n) => near(same(n), new Set(hosted.map((p) => same(p.name)))))
    const askedWrongly = hosted.filter((p) => !marked(p.name, ask))
    visit.ask += ask.length
    visit.asked += asked.length
    visit.askedWrongly += askedWrongly.length
    console.log(`   put to the admin: ${asked.length} of ${ask.length}${ask.length > asked.length ? ` (not asked: ${ask.filter((n) => !asked.includes(n)).join(' ; ')})` : ''}; asked of a place that needs no asking: ${askedWrongly.length}${askedWrongly.length ? ` (${askedWrongly.map((p) => `${p.name} [${p.host}]`).join(' ; ')})` : ''}`)
  }
}
console.log(`\nlists, the reading: ${total.got} of ${total.key} names read (${total.key ? Math.round((100 * total.got) / total.key) : 0}%) on ${total.cases} lists; ${total.extra} names the keys don’t have; ${total.whole} of ${total.cases} read whole`)
if (visit.not) console.log(`lists, not a place to go (marks: ${marks.by}): ${visit.notOut} of ${visit.not} left out; ${visit.wronglyOut} of ${visit.go} places to go left out by mistake`)
if (visit.ask) console.log(`lists, put to the admin (marks: ${marks.by}): ${visit.asked} of ${visit.ask} institutions' dining halls asked about; ${visit.askedWrongly} other places asked about`)
process.exit(0)
