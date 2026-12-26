// The list exam, KCL's list (Dec 26): a file of bare names, linked from
// the certifier's home page. The general reader's parts beside the reader
// written for it (kclWatch.ts, kclRun.ts), on the same guide.
//
//   npx tsx scripts/exam/listsNightKcl.mts
//
// KCL's own reader takes each line of the file for a name, by code. It
// only confirms: a guide place that says KCL and is on the list has its
// date moved; one that says KCL and that no name could be gets a card.
// Nothing is added from a list of bare names.
//
// Reads KCL's page and file and the guide's places (dev, read only), and
// asks the AI to read the list. Files nothing and asks nothing of Google.
import { existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { extractText, getDocumentProxy } from 'unpdf'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
if (!apiKey || !url || url === process.env.PROD_SUPABASE_URL) {
  console.error('Needs OPENAI_API_KEY and the dev database (read only).')
  process.exit(1)
}
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
const { KCL_HOME_URL, kclListLink, kclMatches, kclMissing, parseKclList } = await import('../../src/lib/kclWatch')
const { readPlaceListTwice } = await import('../../src/lib/placeListRead')
const { listAdds, listStanding } = await import('../../src/lib/placeListWatch')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')

const home = await (await fetch(KCL_HOME_URL, { headers: WATCH_FETCH_HEADERS })).text()
const pdfUrl = kclListLink(home, KCL_HOME_URL)
if (!pdfUrl) {
  console.error('KCL’s home page links no list.')
  process.exit(1)
}
const pdf = await fetch(pdfUrl, { headers: WATCH_FETCH_HEADERS })
const { text } = await extractText(await getDocumentProxy(new Uint8Array(await pdf.arrayBuffer())), { mergePages: true })
const { data: rows } = await db.from('resource').select('id,name,category,status,address,phone,details').eq('community_id', 'philly').in('category', ['restaurant', 'grocery']).eq('status', 'approved')
const { data: cats } = await db.from('category').select('id,label,plural_label,active,fields').eq('community_id', 'philly')
const categories = (cats ?? []).map((c) => ({ id: c.id, label: c.label, pluralLabel: c.plural_label ?? c.label, active: c.active !== false, detailFields: c.fields ?? [] })) as never[]
const approved = rows ?? []

// The answer key: the list's own reader.
const own = parseKclList(text as string)
const ownAgree = [...kclMatches(own.entries, approved as never).keys()]
const ownGone = kclMissing(own.entries, approved as never).map((m) => m.listing.id)

// The general reader.
const t = Date.now()
const read = await readPlaceListTwice('KCL', KCL_HOME_URL, text as string, { apiKey })
const s = listStanding('KCL', read.places, approved as never, categories)
const adds = listAdds('KCL', read.places, approved as never, categories)
const bare = read.places.every((p) => !p.address && !p.city && !p.phone)
const nameOf = (id: string) => approved.find((r) => r.id === id)?.name ?? id
const ownNames = new Set(own.entries.map((e) => e.name.toLowerCase()))
const readNames = new Set(read.places.map((p) => p.name.toLowerCase()))
console.log(`KCL's list (${pdfUrl.split('/').pop()}): ${(text as string).length} characters. Its own reader: ${own.entries.length} names. The general reader: ${read.places.length} (whole: ${read.whole}, not in the file's words: ${read.notOnPage}), in ${Math.round((Date.now() - t) / 1000)}s. Bare names: ${bare}.`)
console.log(`names its own reader has that the general one doesn't: ${[...ownNames].filter((n) => !readNames.has(n)).length}; the other way: ${[...readNames].filter((n) => !ownNames.has(n)).length}`)
console.log(`   e.g. only its own: ${[...ownNames].filter((n) => !readNames.has(n)).slice(0, 8).join(' ; ')}`)
console.log(`   e.g. only the general: ${[...readNames].filter((n) => !ownNames.has(n)).slice(0, 8).join(' ; ')}`)
console.log(`\nGuide places that say KCL: ${s.says.length}`)
console.log(`confirmed on the list: its own reader ${ownAgree.length} (${ownAgree.map(nameOf).join(' ; ')}); the general reader ${s.agree.length} (${s.agree.map(nameOf).join(' ; ')})`)
console.log(`to take KCL off: its own reader ${ownGone.length} (${ownGone.map(nameOf).join(' ; ')}); the general reader ${s.gone.length} (${s.gone.map((g) => g.listing.name).join(' ; ')})`)
console.log(`cards to add KCL to a place that doesn't say it (its own reader never does): ${adds.length} (${adds.slice(0, 10).map((a) => a.listing.name).join(' ; ')})`)
process.exit(0)
