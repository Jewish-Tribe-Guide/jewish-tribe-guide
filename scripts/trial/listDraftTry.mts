// A real list through the box's own code, with nothing saved: the drafts
// it would file are written to trials/<name>/drafts.json instead of To do
// (Dec 24). Reads the list's page, Google and each place's site, and asks
// the AI; no database, so no write to dev or live.
//
//   npx tsx scripts/trial/listDraftTry.mts <trial-name> <list-url> "<City, ST>" [most]
//
// The pages are Philly's, as the test seed has them (supabase/seed), so a
// certifier that isn't one of Philly's choices is added to them, in memory
// only, as the route adds it. `most`: at most this many of
// the list's places are drafted (default 8), to keep the run small.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [name, url, region, most = '8'] = process.argv.slice(2)
const apiKey = process.env.OPENAI_API_KEY
if (!name || !url || !region || !apiKey) {
  console.error('Usage: npx tsx scripts/trial/listDraftTry.mts <trial-name> <list-url> "<City, ST>" [most]; needs OPENAI_API_KEY.')
  process.exit(1)
}
const { draftReach, findGiven } = await import('../../src/lib/placeDraftRun')
const { draftList } = await import('../../src/lib/placeListDraft')
const { readPlaceListTwice } = await import('../../src/lib/placeListRead')
const { agencyNamed } = await import('../../src/lib/kosherAgencies')
const { withCertifier } = await import('../../src/lib/placeListDraft')

const rows = (JSON.parse(readFileSync('supabase/seed/tables/category.json', 'utf8')) as Record<string, unknown>[]).filter((r) => r.community_id === 'philly')
const seeded = rows.map((r) => ({ id: r.id, label: r.label, pluralLabel: r.plural_label ?? r.label, active: r.active !== false, hasAddress: r.has_address !== false, hasPhone: r.has_phone !== false, detailFields: r.fields }) as never) as import('../../src/lib/categories').CategoryConfig[]
// The city's own middle, as a community has: with 0, 0 every place a list
// gives no street for was too far away to be the one (Dec 31, Lighthouse's
// list on Providence: 0 of 29).
const middle = ((await (await fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(region)}&key=${process.env.GOOGLE_MAPS_SERVER_KEY}`)).json()) as { results?: { geometry: { location: { lat: number; lng: number } } }[] }).results?.[0]?.geometry.location
if (!middle) throw new Error(`Google doesn’t know ${region}`)
const community = { region, name: region, timezone: 'America/New_York', mapCenter: middle }
const reach = draftReach(apiKey, community)
const dir = path.resolve('trials', name)
mkdirSync(dir, { recursive: true })
const started = Date.now()
try {
  const got = await findGiven(url, { community, categories: seeded, listed: [], waiting: [] }, reach)
  console.log('the box takes it for:', got.ok ? 'one place' : got.why)
  if (got.ok || got.why !== 'list') process.exit(0)
  const who = agencyNamed(`${got.name} ${url}`)?.agency ?? got.name
  // As the route does: its certifier becomes one of the page's choices (here, in memory only).
  const more = withCertifier(seeded, who)
  console.log(more.length ? `adds the choice: ${more[0].added} (to ${more.map((m) => m.category.id).join(', ')})` : 'adds no choice')
  const categories = seeded.map((c) => more.find((m) => m.category.id === c.id)?.category ?? c)
  const filed: unknown[] = []
  const count = await draftList(
    { who, url, page: got.home },
    { community, categories, listed: [], waiting: [] },
    {
      ...reach,
      readList: async (w, u, text) => {
        const read = await readPlaceListTwice(w, u, text, { apiKey })
        console.log(`${w}: ${read.places.length} places read${read.whole ? '' : ' (not the whole list)'}; ${read.leftOut} left out by rule, ${read.notOnPage} names not on the page`)
        return { ...read, places: read.places.slice(0, Number(most)) }
      },
    },
    { quickAfter: started + 150_000, stopAfter: started + 225_000, file: async (d) => void filed.push(d) },
  )
  writeFileSync(path.join(dir, 'drafts.json'), JSON.stringify(filed, null, 1))
  console.log('counts:', JSON.stringify(count), `in ${Math.round((Date.now() - started) / 1000)}s`)
  for (const d of filed as { name: string; address: string; category: string; details: Record<string, unknown>; draft: { look: { label: string; why: string }[]; sources: Record<string, { from: string }> } }[]) {
    const facts = Object.entries(d.draft.sources).map(([k, v]) => `${k}:${v.from}`).join(' ')
    console.log(`- ${d.name} | ${d.category} | ${d.address ? 'has address' : 'NO address'} | ${facts}${d.draft.look.length ? ` | look: ${d.draft.look.map((l) => `${l.label} (${l.why})`).join('; ')}` : ' | nothing to look at'}`)
  }
} finally {
  await reach.close?.().catch(() => {})
}
process.exit(0)
