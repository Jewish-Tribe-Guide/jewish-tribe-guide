// A name through the Add box's finder (findGiven), with nothing saved:
// Google Maps, a web search for the place's own site when Maps has none,
// and its page opened. No database, so no write to dev or live.
//
//   npx tsx scripts/trial/findTry.mts [--fill] "<City, ST>" "<name>" ["<name>" …]
// With --fill each place found is also drafted (its site read, the AI asked),
// and what would be filed is printed. A word, not a setting: every setting
// the code reads has to be in .env.example (envExample.test.ts).
import { readFileSync, existsSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const args = process.argv.slice(2)
const fill = args.includes('--fill')
const [region, ...names] = args.filter((a) => a !== '--fill')
const apiKey = process.env.OPENAI_API_KEY
if (!region || !names.length || !apiKey) {
  console.error('Usage: npx tsx scripts/trial/findTry.mts "<City, ST>" "<name>" ["<name>" …]; needs OPENAI_API_KEY.')
  process.exit(1)
}
const { draftReach, fillDraft, findGiven } = await import('../../src/lib/placeDraftRun')
const rows = (JSON.parse(readFileSync('supabase/seed/tables/category.json', 'utf8')) as Record<string, unknown>[]).filter((r) => r.community_id === 'philly')
const categories = rows.map((r) => ({ id: r.id, label: r.label, pluralLabel: r.plural_label ?? r.label, active: r.active !== false, hasAddress: r.has_address !== false, hasPhone: r.has_phone !== false, detailFields: r.fields ?? [] })) as never[]
const community = { slug: 'trial', region, name: region, timezone: 'America/New_York', mapCenter: { lat: 0, lng: 0 } } as never
const reach = draftReach(apiKey, community)
try {
  for (const name of names) {
    const started = Date.now()
    const got = await findGiven(name, { community, categories, listed: [], waiting: [] }, reach)
    const secs = Math.round((Date.now() - started) / 1000)
    if (!got.ok) console.log(`"${name}" -> ${got.why} (${secs}s)`)
    else console.log(`"${name}" -> ${got.found.name} | ${got.found.address || 'no address'} | ${got.found.website ?? 'no website'} | page: ${got.found.category.id} | ${got.found.place ? 'on Maps' : 'NOT on Maps, by its own site'} (${secs}s)`)
    if (got.ok && fill) {
      const d = await fillDraft(got.found, { community }, reach)
      const skip = new Set(['placeId', 'googleAutofill', 'businessStatus'])
      for (const [k, v] of Object.entries(d.details ?? {})) if (!skip.has(k)) console.log(`   ${k}: ${(typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 170)}  <- ${d.draft.sources[k]?.from ?? '?'}`)
      for (const l of d.draft.look) console.log(`   LOOK ${l.kind}: ${l.label}: ${l.why}`)
    }
  }
} finally {
  await reach.close?.()
}
