// The list exam, its second part (Dec 25): what a night's reading of a
// certifier's list comes to, by the general reader, beside what the
// reader written for that list alone finds. The old reader's findings are
// the answer key: it has run on live for weeks, and an admin has acted on
// what it filed. The general reader can take a list over when it finds the
// same things.
//
//   npx tsx scripts/exam/listsNight.mts
//
// Reads the certifier's page and the guide's places (dev, read only), and
// asks the AI to read the list. Files nothing and asks nothing of Google.
import { existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
if (!apiKey || !url || url === process.env.PROD_SUPABASE_URL) {
  console.error('Needs OPENAI_API_KEY and the dev database (read only).')
  process.exit(1)
}
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
const { KEYSTONE_LIST_URL, compareKeystone, parseKeystoneList } = await import('../../src/lib/keystoneWatch')
const { readPlaceListTwice } = await import('../../src/lib/placeListRead')
const { knownByName, listAdds, listStanding, notSomewhereToGo, stillLinked, withListLinks } = await import('../../src/lib/placeListWatch')
const { htmlToText } = await import('../../src/lib/menuReader')

const COMMUNITY = 'philly'
const WHO = 'Keystone-K'
const { fetchPublic } = await import('../../src/lib/menuReader')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const page = await fetchPublic(KEYSTONE_LIST_URL, { headers: WATCH_FETCH_HEADERS })
if (!page || page.type !== 'html') {
  console.error('The list didn’t open.')
  process.exit(1)
}
const html = page.body
const { data: rows } = await db.from('resource').select('id,name,category,status,address,phone,details').eq('community_id', COMMUNITY)
const { data: cats } = await db.from('category').select('id,label,plural_label,active,fields').eq('community_id', COMMUNITY)
const categories = (cats ?? []).map((c) => ({ id: c.id, label: c.label, pluralLabel: c.plural_label ?? c.label, active: c.active !== false, detailFields: c.fields ?? [] })) as never[]
const food = (rows ?? []).filter((r) => (cats ?? []).some((c) => c.id === r.category && (c.fields ?? []).some((f: { key: string; holds?: string }) => f.holds === 'hechsher' || f.key === 'kosherCert')))

// The answer key: the list's own reader.
const entries = parseKeystoneList(html)
const old = compareKeystone(entries, food.filter((r) => r.status === 'approved') as never)
const oldBy = (kind: string) => old.filter((f) => f.kind === kind)
const nameOf = (f: { kind: string; listing?: { name: string }; entry?: { name: string } }) => f.listing?.name ?? f.entry?.name ?? '?'

// The general reader.
const reading = await readPlaceListTwice(WHO, KEYSTONE_LIST_URL, htmlToText(html), { apiKey })
const read = { ...reading, places: withListLinks(reading.places, html, KEYSTONE_LIST_URL) }
console.log(`links put on ${read.places.filter((p) => p.link).length} of ${read.places.length}; phones read on ${read.places.filter((p) => p.phone).length}`)
const approved = food.filter((r) => r.status === 'approved')
const known = food.map((r) => ({ name: r.name as string, address: r.address as string | null, phone: r.phone as string | null, details: r.details as Record<string, unknown> }))
const fresh = read.places.filter((p) => !notSomewhereToGo(p) && !knownByName(p, known))
const standing0 = listStanding(WHO, read.places, approved as never, categories)
const linked = stillLinked(approved as never, html, KEYSTONE_LIST_URL)
const standing = { ...standing0, gone: standing0.gone.filter((g) => !linked.has(g.listing.id)) }
const adds = listAdds(WHO, read.places, approved as never, categories)

const key = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const same = (a: string, b: string) => key(a) === key(b) || key(a).startsWith(key(b)) || key(b).startsWith(key(a))
function beside(title: string, was: string[], now: string[]) {
  const both = was.filter((w) => now.some((n) => same(n, w)))
  const onlyOld = was.filter((w) => !now.some((n) => same(n, w)))
  const onlyNew = now.filter((n) => !was.some((w) => same(n, w)))
  console.log(`\n${title}: its own reader ${was.length}, the general reader ${now.length}; both ${both.length}`)
  if (onlyOld.length) console.log(`   only its own reader: ${onlyOld.join(' ; ')}`)
  if (onlyNew.length) console.log(`   only the general reader: ${onlyNew.join(' ; ')}`)
  return { both: both.length, onlyOld: onlyOld.length, onlyNew: onlyNew.length }
}
console.log(`${WHO}'s list: its own reader read ${entries.length} entries; the general reader ${read.places.length} (whole: ${read.whole}, not in the page's words: ${read.notOnPage})`)
const a = beside('New places the guide lacks', oldBy('new').map(nameOf), fresh.map((p) => p.name))
const b = beside('Places that say the certifier and left the list', oldBy('gone').map(nameOf), standing.gone.map((g) => g.listing.name))
const c = beside('Places on the list to change (add the certifier, Meat or Dairy, its link)', oldBy('update').map(nameOf), adds.map((x) => x.listing.name))
const total = a.both + b.both + c.both
const of = oldBy('new').length + oldBy('gone').length + oldBy('update').length
console.log(`\nlists, a night's reading: ${total} of its own reader's ${of} findings found; ${a.onlyNew + b.onlyNew + c.onlyNew} the general reader finds alone`)
process.exit(0)
