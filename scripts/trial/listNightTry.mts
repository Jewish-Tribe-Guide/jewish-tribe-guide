// A night's reading of a real list through the nightly code, with nothing
// saved (Dec 24; placeListRun.ts). The list's page, the AI and Google are
// real; the guide is pretend, built from the reading itself, so all three
// outcomes show: the list's first places are "in the guide" saying its
// certifier (they should agree), its next `fresh` are left out (they should
// be drafted), and one made-up place says its certifier and isn't on the
// list (it should get the "no longer on the list" card). No database, so
// no write to dev or live.
//
//   npx tsx scripts/trial/listNightTry.mts <list-url> "<City, ST>" [fresh] ["<whose list>"]
import { readFileSync, existsSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [url, region, fresh = '2', named] = process.argv.slice(2)
const apiKey = process.env.OPENAI_API_KEY
if (!url || !region || !apiKey) {
  console.error('Usage: npx tsx scripts/trial/listNightTry.mts <list-url> "<City, ST>" [fresh]; needs OPENAI_API_KEY.')
  process.exit(1)
}
const { runPlaceListWatch } = await import('../../src/lib/placeListRun')
const { readPlaceList } = await import('../../src/lib/placeListRead')
const { withCertifier } = await import('../../src/lib/placeListDraft')
const { agencyNamed } = await import('../../src/lib/kosherAgencies')
const { draftFieldsOf } = await import('../../src/lib/placeDraft')
const { agencyChoice } = await import('../../src/lib/placeDraftGiven')
const { pageTextHash } = await import('../../src/lib/eventsPageReader')
const { htmlToText, fetchPublic } = await import('../../src/lib/menuReader')

const seedRows = (JSON.parse(readFileSync('supabase/seed/tables/category.json', 'utf8')) as Record<string, unknown>[]).filter((r) => r.community_id === 'philly')
const seeded = seedRows.map((r) => ({ id: r.id, label: r.label, pluralLabel: r.plural_label ?? r.label, active: r.active !== false, hasAddress: r.has_address !== false, hasPhone: r.has_phone !== false, detailFields: r.fields }) as never) as import('../../src/lib/categories').CategoryConfig[]
// The Add box names it from the page's own title; here it's said.
const who = named ?? agencyNamed(url)?.agency ?? new URL(url).hostname.replace(/^www\./, '')
const more = withCertifier(seeded, who)
const categories = more ? seeded.map((c) => (c.id === more.category.id ? more.category : c)) : seeded
const page = categories.find((c) => c.active !== false && draftFieldsOf(c).hechsher)!
const field = draftFieldsOf(page).hechsher!
const cert = agencyChoice(who, field.options ?? [])
console.log(`whose list: ${who}; its places go on "${page.label}", saying "${cert || '(not one of its choices)'}"`)
const community = { region, mapCenterLabel: null, name: region, timezone: 'America/New_York', mapCenter: { lat: 0, lng: 0 } }

const filedNew: { name: string; address: string; details: Record<string, unknown> }[] = []
const filedGone: { name: string; note: string }[] = []
let agreed = 0
let read: Awaited<ReturnType<typeof readPlaceList>> | null = null
const listing = (id: string, name: string, address: string) => ({ id, name, category: page.id, status: 'approved', address, phone: null, anchor_id: 'community', distance: null, details: { [field.key]: [cert] } }) as never

const reach = {
  readList: async (w: string, u: string, text: string) => {
    read = await readPlaceList(w, u, text, { apiKey })
    console.log(`read: ${read.places.length} places${read.whole ? '' : ' (not the whole list)'}; ${read.leftOut} left out by rule, ${read.notOnPage} names not on the page`)
    return read
  },
  guide: async () => {
    const have = read!.places.slice(0, Math.max(0, read!.places.length - Number(fresh)))
    return { community, categories, rows: [...have.map((p, i) => listing(`have-${i}`, p.name, p.address ?? '')), listing('made-up', 'Made-up Deli of Nowhere', '1 Nowhere St')], pending: [], earlier: [] } as never
  },
  fileNew: async (_c: string, d: { name: string; address: string; details: Record<string, unknown> }) => void filedNew.push(d),
  fileGone: async (_c: string, g: { listing: { name: string } }, _p: unknown, note: string) => void filedGone.push({ name: g.listing.name, note }),
  confirm: async (_c: string, ids: readonly string[]) => (agreed = ids.length),
}

const started = Date.now()
const first = await runPlaceListWatch({ communityId: 'nowhere', url, label: who, pageHash: 'an older reading' }, { aiReads: 30 }, { apiKey, reach: reach as never })
console.log(`\nthe night its words changed (${Math.round((Date.now() - started) / 1000)}s):`, JSON.stringify({ ...first, ...('check' in first && first.check ? { check: { ...first.check } } : {}) }, null, 1))
console.log(`agreed with, their hechsher dated: ${agreed}`)
console.log(`new places sent to To do: ${filedNew.length}`)
for (const d of filedNew) console.log(`- ${d.name} | ${d.address || 'NO address'} | ${field.key}: ${JSON.stringify(d.details[field.key])}`)
console.log(`"no longer on the list" cards: ${filedGone.length}`)
for (const g of filedGone) console.log(`- ${g.name}\n  ${g.note.replace(/\n/g, '\n  ')}`)

// The next night, the same words: the AI must not be asked.
const got = await fetchPublic(url).catch(() => null)
const hash = 'pageHash' in first ? first.pageHash : got?.type === 'html' ? pageTextHash(htmlToText(got.body)) : undefined
let asked = false
const budget = { aiReads: 30 }
const next = await runPlaceListWatch({ communityId: 'nowhere', url, label: who, pageHash: hash }, budget, { apiKey, reach: { ...reach, readList: async () => ((asked = true), read!) } as never })
console.log(`\nthe next night, same words: ${asked ? 'THE AI WAS ASKED AGAIN' : 'the AI was not asked'}; reads left ${budget.aiReads} of 30;`, JSON.stringify(next))
process.exit(0)
