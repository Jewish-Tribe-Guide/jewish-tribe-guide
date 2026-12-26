// The list exam, Mekor Habracha's list (Dec 25): what a night's reading
// comes to by the general reader, beside the reader written for this list
// (mekorWatch.ts), on the same guide. As scripts/exam/listsNight.mts does
// for Keystone-K's.
//
//   npx tsx scripts/exam/listsNightMekor.mts
//
// Mekor's list names a certifier for each place. By the design it is
// whole about its own (the IKC's: a place the guide says is IKC that the
// list doesn't have under IKC gets a card) and a mention of the others
// (it may add one, never take one off), and says nothing of a certifier
// with a list of its own here (Keystone-K, KCL).
//
// Reads the list's page and the guide's places (dev, read only), and asks
// the AI to read the list. Files nothing and asks nothing of Google.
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
const { MEKOR_LIST_URL, compareMekor, parseMekorList, pendingCreates } = await import('../../src/lib/mekorWatch')
const { readPlaceListTwice } = await import('../../src/lib/placeListRead')
const { anothersToSay, knownByName, listAdds, listStanding, notSomewhereToGo, stillLinked, withListLinks } = await import('../../src/lib/placeListWatch')
const { fetchPublic, htmlToText } = await import('../../src/lib/menuReader')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')

const WHO = 'IKC'
const OWN_LISTS = ['Keystone-K', 'KCL']
const page = await fetchPublic(MEKOR_LIST_URL, { headers: WATCH_FETCH_HEADERS })
if (!page || page.type !== 'html') {
  console.error('The list didn’t open.')
  process.exit(1)
}
const html = page.body
const { data: rows } = await db.from('resource').select('id,name,category,status,address,phone,anchor_id,distance,details').eq('community_id', 'philly').in('category', ['restaurant', 'grocery']).in('status', ['approved', 'archived'])
const { data: cats } = await db.from('category').select('id,label,plural_label,active,fields').eq('community_id', 'philly')
const { data: waitingRows } = await db.from('submission').select('id,payload').eq('community_id', 'philly').eq('status', 'pending').eq('operation', 'create')
const categories = (cats ?? []).map((c) => ({ id: c.id, label: c.label, pluralLabel: c.plural_label ?? c.label, active: c.active !== false, detailFields: c.fields ?? [] })) as never[]
const all = rows ?? []
const approved = all.filter((r) => r.status === 'approved')
const pending = pendingCreates((waitingRows ?? []) as never, ['restaurant', 'grocery'])

// The answer key: the list's own reader.
const { entries } = parseMekorList(html)
const old = compareMekor(entries, all as never, pending)
const oldNew = old.flatMap((f) => (f.kind === 'new' ? [f.entry.name] : []))
const oldOff = old.flatMap((f) => (f.kind === 'only-here' ? [f.listing.name] : f.kind === 'hechsher' && f.removed.includes('IKC') ? [f.listing.name] : []))
const oldOffOther = old.flatMap((f) => (f.kind === 'hechsher' && f.removed.some((c) => c !== 'IKC') ? [`${f.listing.name} (${f.removed.filter((c) => c !== 'IKC').join(', ')})`] : []))
const oldAdd = old.flatMap((f) => (f.kind === 'hechsher' && f.added.length ? [`${f.listing.name}`] : []))

// The general reader.
const reading = await readPlaceListTwice(WHO, MEKOR_LIST_URL, htmlToText(html), { apiKey })
const places = withListLinks(reading.places, html, MEKOR_LIST_URL)
const known = [...all.map((r) => ({ name: r.name as string, address: r.address as string | null, phone: r.phone as string | null, details: r.details as Record<string, unknown> })), ...pending.map((p) => ({ name: p.name, address: p.address, phone: p.phone, details: p.details }))]
const fresh = places.filter((p) => !notSomewhereToGo(p) && !anothersToSay(p, OWN_LISTS) && !knownByName(p, known))
const s0 = listStanding(WHO, places, approved as never, categories)
const linked = stillLinked(approved as never, html, MEKOR_LIST_URL)
const gone = s0.gone.filter((g) => !linked.has(g.listing.id))
const adds = listAdds(WHO, places, approved as never, categories, OWN_LISTS).filter((a) => a.only !== 'type')

const key = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'.]/g, '').replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const same = (a: string, b: string) => key(a) === key(b) || key(a).startsWith(key(b)) || key(b).startsWith(key(a))
let found = 0
let of = 0
let alone = 0
function beside(title: string, was: string[], now: string[]) {
  const both = was.filter((w) => now.some((n) => same(n, w)))
  const onlyOld = was.filter((w) => !now.some((n) => same(n, w)))
  const onlyNew = now.filter((n) => !was.some((w) => same(n, w)))
  found += both.length
  of += was.length
  alone += onlyNew.length
  console.log(`\n${title}: its own reader ${was.length}, the general reader ${now.length}; both ${both.length}`)
  if (onlyOld.length) console.log(`   only its own reader: ${onlyOld.join(' ; ')}`)
  if (onlyNew.length) console.log(`   only the general reader: ${onlyNew.join(' ; ')}`)
}
console.log(`Mekor's list: its own reader read ${entries.length} entries; the general reader ${places.length} (whole: ${reading.whole}, not in the page's words: ${reading.notOnPage}); a certifier read for ${places.filter((p) => p.agency).length}`)
beside('New places the guide lacks', oldNew, fresh.map((p) => p.name))
beside('Places to take IKC off (not on the list under IKC)', oldOff, gone.map((g) => g.listing.name))
beside('Places to add a certifier to', oldAdd, adds.map((a) => `${a.listing.name}`))
console.log(`\nBy the design the general reader does not: take another certifier off (its own reader would, for ${oldOffOther.length}: ${oldOffOther.join(' ; ') || 'none'})`)
console.log(`\nlists, a night's reading of Mekor's: ${found} of its own reader's ${of} findings found; ${alone} the general reader finds alone`)
process.exit(0)
