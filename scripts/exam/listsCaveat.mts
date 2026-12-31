// The list exam, its fourth part (Dec 31): what a list says isn't
// certified at a place. A certifier's list sometimes certifies part of a
// place: "the bar includes some non-kosher beverages", "pretzels only",
// "only beer produced by the brand is certified". A draft that carries the
// certifier and not that says more than the certifier does (Pittsburgh's
// rehearsal, Dec 31: a brewery drafted as certified).
//
//   npx tsx scripts/exam/listsCaveat.mts save    save Pittsburgh's, Kansas City's and Columbus's lists as cases
//   npx tsx scripts/exam/listsCaveat.mts [part]  read every case (or those whose id has `part`)
//
// Runs today's list reader over the saved lists (exam/lists/pages, as
// listsRead.mts) and marks, against rows a person marked as part-certified
// (exam/lists/pages/_part-certified.json): how many of them come out with
// the page's own words for what isn't certified (listCaveat, what a draft
// is given), and how many other rows are given such words by mistake.
// The lists are read at once, so a run is about as long as its longest
// list. Asks the AI; no Google, no database.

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
  // Each list's places, written out by a person from its page (Claude, Dec 31).
  const cases = [
    { id: 'pittsburgh', who: 'Vaad Harabonim of Pittsburgh', url: 'https://www.vaadpgh.org/kashrus/our-establishments', names: ['Bunny Bakes', 'Nothing Bundt Cakes E. Liberty', 'Pigeon Bagels', 'Giant Eagle Bakery Squirrel Hill', 'The Pop Cakery LLC', 'Bruster\'s Real Ice Cream Squirrel Hill', 'Bruster’s Real Ice Cream – Shadyside', 'Cafe Eighteen @ Pinskers', 'Tahini by Elegant Edge @ CMU', 'Fire & Stone – Resnik Dining Hall (CMU)', 'Manna Takeout by Elegant Edge', 'Mondays Brewery', 'Zebra Lounge', 'Milky Way', 'The Edge by Elegant Edge @ CMU', 'Sweet Plantain', 'Rita\'s Squirrel Hill', 'Jewish Community Center of Greater Pittsburgh', 'Creative Kosher / Deena\'s Dishes', 'Elegant Edge Catering', 'Murray Avenue Kosher'] },
    { id: 'columbus', who: 'Buckeye Kosher', url: 'https://buckeyekosher.org/establishments/', names: ['Creekside at the Village', 'The Geraldine Schottenstein Cottage', 'The Jewish Community Center of Greater Columbus', 'Brownie Points', 'Krispy Kreme', 'Matt’s Bakery', 'Giorgio Cookie Co', 'Silver Bridge Coffee', 'Catering by Chani', 'Hillel Cafe', 'Saba Mediterranean Grill', 'Alibabka', 'Arie Catering', 'Cameron Mitchell Premier Events', 'Simply Special Catering', 'East Pizzeria', 'Saba Middle Eastern Grill', 'Smoked on Chai BBQ', 'Crunchy RaRa', 'Graeters', 'Nola Daq Shaq'] },
    { id: 'kansas-city', who: 'Vaad HaKashruth of Kansas City', url: 'https://vaadkc.org/eat', names: ['Cold Stone Creamery', 'Hen House Market', 'Heritage Center Lunch Program', 'Meshuggah Bagels', 'Ram’s Café', 'Krispy Kreme', 'Strawberry Hill Baking Company', 'Emily Kate’s Gluten Free Bakery'] },
  ]
  mkdirSync(dir, { recursive: true })
  for (const c of cases) {
    if (existsSync(path.join(dir, `${c.id}.json`))) {
      console.log(`${c.id}: kept as saved`)
      continue
    }
    const page = await fetchPublic(c.url, { headers: WATCH_FETCH_HEADERS })
    if (!page || page.type !== 'html') throw new Error(`${c.url} didn’t open`)
    const text = htmlToText(page.body)
    writeFileSync(path.join(dir, `${c.id}.json`), `${JSON.stringify({ ...c, text, key: 'written out from the page by Claude, Dec 31', savedAt: new Date().toISOString() }, null, 1)}\n`)
    console.log(`${c.id}: ${c.names.length} names in its key, ${text.length} characters`)
  }
  process.exit(0)
}

type Marks = Record<string, { part: string[]; unsure: string[] } | string>
const marksFile = path.join(dir, '_part-certified.json')
if (!existsSync(marksFile)) {
  console.error('No marks in exam/lists/pages/_part-certified.json.')
  process.exit(1)
}
const marks: Marks = JSON.parse(readFileSync(marksFile, 'utf8'))
const { readPlaceListTwice } = await import('../../src/lib/placeListRead')
const { listCaveat, listCaveatToAsk } = await import('../../src/lib/kosherListFood')
const only = process.argv[2]
const total = { part: 0, said: 0, wrongly: 0, others: 0, front: 0 }
await Promise.all(readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map(async (file) => {
  const c = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as Case
  if (only && !c.id.includes(only)) return
  const m = marks[c.id]
  if (!m || typeof m === 'string') return
  const read = await readPlaceListTwice(c.who, c.url, c.text, { apiKey })
  const near = (a: string, names: string[]) => names.some((n) => same(n) === same(a) || (Math.min(same(n).length, same(a).length) >= 6 && (same(a).startsWith(same(n)) || same(n).startsWith(same(a)))))
  // What a draft would be given: the page's own words, or nothing.
  const listed = read.places.map((p) => p.name)
  const caveat = (p: (typeof read.places)[number]) => listCaveat(p, c.text, listed) || listCaveatToAsk(p, c.text, listed)
  // Or what a draft says on its front from the reader's note of the status.
  const front = m.part.filter((n) => read.places.some((p) => near(p.name, [n]) && (caveat(p) || p.notes?.trim())))
  total.front += front.length
  const given = read.places.filter((p) => caveat(p))
  const flagged = read.places.filter((p) => p.all_kosher === false)
  const said = m.part.filter((n) => given.some((p) => near(p.name, [n])))
  const wrongly = given.filter((p) => !near(p.name, m.part) && !near(p.name, m.unsure))
  total.part += m.part.length
  total.said += said.length
  total.wrongly += wrongly.length
  total.others += read.places.length - m.part.length - m.unsure.length
  console.log(`\n${c.id}: ${said.length} of ${m.part.length} part-certified rows given the page’s words; ${wrongly.length} other rows given some by mistake; the reader itself flagged ${flagged.length} rows`)
  for (const n of m.part.filter((x) => !said.includes(x))) {
    const p = read.places.find((q) => near(q.name, [n]))
    console.log(`   not said: ${n} | reader: ${p ? `all_kosher ${p.all_kosher}, not_kosher “${p.not_kosher ?? ''}”, notes “${p.notes ?? ''}”` : 'row not read'}`)
  }
  for (const p of given) console.log(`   ${near(p.name, m.part) ? 'right' : near(p.name, m.unsure) ? 'unsure' : 'WRONG'}: ${p.name} → ${listCaveat(p, c.text, listed) ? 'written' : 'asked'} “${caveat(p)}”`)
}))
console.log(`\nlists, what isn’t certified (marks: ${marks.by}): ${total.said} of ${total.part} part-certified rows given the page’s words, ${total.front} with those or the reader’s note on the draft’s front; ${total.wrongly} of ${total.others} other rows given some by mistake`)
process.exit(0)
