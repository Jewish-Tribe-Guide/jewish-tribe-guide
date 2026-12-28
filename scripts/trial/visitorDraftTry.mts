// A visitor's new place through the drafter a Tell us message uses
// (messageDraft.ts), with nothing saved (Dec 24). Reads Google and the
// place's own site and asks the AI; no database, so no write to dev or
// live. Prints what would be filed.
//
//   npx tsx scripts/trial/visitorDraftTry.mts "<City, ST>" <page-id> "<name>" ["<address>"]
import { readFileSync, existsSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [region, page, name, address] = process.argv.slice(2)
const apiKey = process.env.OPENAI_API_KEY
if (!region || !page || !name || !apiKey) {
  console.error('Usage: npx tsx scripts/trial/visitorDraftTry.mts "<City, ST>" <page-id> "<name>" ["<address>"]; needs OPENAI_API_KEY.')
  process.exit(1)
}
const { messageDrafter, withSendersWords } = await import('../../src/lib/messageDraft')
const rows = (JSON.parse(readFileSync('supabase/seed/tables/category.json', 'utf8')) as Record<string, unknown>[]).filter((r) => r.community_id === 'philly')
const categories = rows.map((r) => ({ id: r.id, label: r.label, pluralLabel: r.plural_label ?? r.label, active: r.active !== false, hasAddress: r.has_address !== false, hasPhone: r.has_phone !== false, detailFields: r.fields ?? [] })) as never[]
const category = (categories as { id: string }[]).find((c) => c.id === page)
if (!category) {
  console.error(`No page "${page}". Pages: ${(categories as { id: string }[]).map((c) => c.id).join(', ')}`)
  process.exit(1)
}
const community = { slug: 'trial', region, name: region, timezone: 'America/New_York', mapCenter: { lat: 0, lng: 0 } } as never
const drafter = messageDrafter(community, apiKey)
if (!drafter) {
  console.error('The readers aren’t set up here (no Google key).')
  process.exit(1)
}
const started = Date.now()
try {
  const got = await drafter.draft({ place: { name, address }, category: category as never, categories, listed: [], waiting: [] })
  const secs = Math.round((Date.now() - started) / 1000)
  if (!got) console.log(`no draft in ${secs}s: the words would be filed as sent`)
  else if ('already' in got) console.log(`already ${got.where}: ${got.already}`)
  else {
    const filed = withSendersWords(got.draft, { name, category: page, address: address ?? '', details: {} } as never) as { name: string; address?: string; phone?: string; details?: Record<string, unknown>; draft: { sources: Record<string, { from: string }>; look: { label: string; why: string; kind: string }[] } }
    console.log(`drafted in ${secs}s: ${filed.name} | ${filed.address} | ${filed.phone ?? ''}`)
    console.log('facts filled:', Object.entries(filed.draft.sources).map(([k, v]) => `${k} (${v.from})`).join(', '))
    console.log('to look at:', filed.draft.look.map((l) => `${l.label}: ${l.why}`).join(' | ') || 'nothing')
  }
} finally {
  await drafter.close()
}
