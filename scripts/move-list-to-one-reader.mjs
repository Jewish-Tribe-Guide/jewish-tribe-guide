// Moves one of a community's certifier lists from the reader written for
// it to the one list reader (docs/design.md; placeListRun.ts). The list's
// row is marked as a list an admin gave, named for its certifier, and its
// fingerprint cleared so the next night reads it. Nothing else changes:
// no place, no suggestion. The reader written for the list is left in
// the code until every list has moved.
//
//   node --env-file=.env.local scripts/move-list-to-one-reader.mjs --community=philly --url=https://keystone-k.org/establishments/ --certifier=Keystone-K                 # dry run, dev/test
//   node --env-file=.env.local scripts/move-list-to-one-reader.mjs --community=philly --url=… --certifier=… --apply         # write, dev/test
//   node --env-file=.env.local scripts/move-list-to-one-reader.mjs --community=philly --url=… --certifier=… --prod          # dry run, production
//   node --env-file=.env.local scripts/move-list-to-one-reader.mjs --community=philly --url=… --certifier=… --prod --apply  # write, production
//
// Production only with --prod, only with the user's go-ahead, and only
// once the code that reads a moved list is deployed there. Writes nothing
// without --apply. `--certifier` is the list's own certifier as the
// guide's hechsher choices word it ("Keystone-K", "IKC", "KCL").

import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { readLiveWithReadKey } from './liveReadKey.mjs'
import { liveWriteKey } from './liveWriteKey.mjs'

readLiveWithReadKey()

/** As src/lib/placeListWatch.ts marks a list on the one reader. */
export const PLACE_LIST_CREATOR = 'place list'

const sameAddress = (a, b) => String(a).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '').toLowerCase() === String(b).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '').toLowerCase()

/** What moving would change, or why not: `{ id, set }`, `{ done: true }`
 *  when it has moved already, or `{ error }`. */
export function planMove(watches, url, certifier) {
  const rows = watches.filter((w) => sameAddress(w.url, url))
  if (rows.length === 0) return { error: 'No source at that address.' }
  if (rows.length > 1) return { error: `${rows.length} sources at that address: not guessed.` }
  const [w] = rows
  if (!w.active) return { error: 'That source is switched off.' }
  if (w.resource_id) return { error: 'That source is a place’s own, not a list.' }
  if (w.created_by === PLACE_LIST_CREATOR && w.label === certifier && w.kind === 'website') return { done: true }
  return { id: w.id, set: { kind: 'website', created_by: PLACE_LIST_CREATOR, label: certifier, page_hash: null } }
}

async function main() {
  const APPLY = process.argv.includes('--apply')
  const PROD = process.argv.includes('--prod')
  const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
  const [community, listUrl, certifier] = [arg('community'), arg('url'), arg('certifier')]
  if (!community || !listUrl || !certifier) {
    console.error('Needs --community=<its address>, --url=<the list’s address> and --certifier=<as the guide words it>.')
    process.exit(1)
  }
  const url = PROD ? process.env.PROD_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = PROD ? (APPLY ? liveWriteKey() : process.env.PROD_SUPABASE_READ_KEY) : process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error(PROD ? (APPLY ? 'Needs PROD_SUPABASE_URL, and the write key from the Keychain (jtg-prod-write, the owner clicks Allow) or PROD_SUPABASE_SERVICE_ROLE_KEY given for this one run: it writes.' : 'Needs PROD_SUPABASE_URL and PROD_SUPABASE_READ_KEY.') : 'Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.')
    process.exit(1)
  }
  const db = createClient(url, key)
  console.log(`\nTarget:  ${PROD ? 'PRODUCTION' : 'dev/test'}`)
  console.log(`Project: ${url}`)
  console.log(APPLY ? 'Mode:    APPLY (writing)\n' : 'Mode:    dry run (pass --apply to write)\n')

  const { data: watches, error } = await db.from('watch').select('id,kind,url,label,active,created_by,resource_id').eq('community_id', community)
  if (error) {
    console.error(`Could not read ${community}'s sources: ${error.message}`)
    process.exit(1)
  }
  const { data: fields } = await db.from('category').select('fields').eq('community_id', community)
  const choices = (fields ?? []).flatMap((c) => c.fields ?? []).filter((f) => f.type === 'select' && (f.holds === 'hechsher' || f.key === 'kosherCert')).flatMap((f) => (f.options ?? []).map((o) => o.value))
  if (!choices.includes(certifier)) {
    console.error(`"${certifier}" isn't one of ${community}'s hechsher choices (${[...new Set(choices)].join(', ')}): a list named for it would match nothing.`)
    process.exit(1)
  }
  const plan = planMove(watches, listUrl, certifier)
  if (plan.error) {
    console.error(plan.error)
    process.exit(1)
  }
  if (plan.done) return console.log('Nothing to change: it is on the one list reader already.')
  const was = watches.find((w) => w.id === plan.id)
  console.log(`${community}: ${was.url}`)
  console.log(`  was: kind ${was.kind}, named "${was.label}"`)
  console.log(`  to:  kind ${plan.set.kind}, named "${plan.set.label}", on the one list reader; read again on its next run`)
  if (!APPLY) return console.log('\n1 source would change. No place and no suggestion is changed.')
  const { error: writeError } = await db.from('watch').update(plan.set).eq('id', plan.id)
  if (writeError) {
    console.error(`Could not write: ${writeError.message}`)
    process.exit(1)
  }
  console.log('\nMoved. Its next run, tonight or an admin’s check, reads it with the one list reader.')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()
