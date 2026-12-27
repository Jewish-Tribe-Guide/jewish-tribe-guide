// Puts each hospital's Refuah page onto its waiting suggestion (Dec 27).
//
// Until Dec 25 a hospital the Refuah watch suggested had its Refuah page
// only in the card's note, and the page's Refuah link field stood empty
// (the user: "it didn't put in the refuah link"). The watch fills it now
// (refuahMatch.ts, refuahLinkField), but it never suggests a hospital
// twice, so the ones suggested before still wait without it. Where that
// field is required they can't be approved as they are (the user, Dec 27:
// "refuah links are required before approving").
//
// For each suggestion of a new place that the Refuah watch made and that
// still waits, with a Refuah page in its note and none in its link field:
// the page from the note is written into the field. Nothing else of the
// suggestion changes, and nothing that isn't waiting is touched.
//
//   node --env-file=.env.local scripts/refuah-links-on-suggestions.mjs --community=philly            dry run, dev
//   node --env-file=.env.local scripts/refuah-links-on-suggestions.mjs --community=philly --prod     dry run, live (read key)
//   ... --prod --apply                                                                              writes to live: the owner's go-ahead, every time

import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { readLiveWithReadKey } from './liveReadKey.mjs'
import { liveWriteKey } from './liveWriteKey.mjs'

readLiveWithReadKey()

/** As src/lib/refuahWatch.ts names the watch on what it files. */
export const REFUAH_WATCH_NAME = 'Refuah (automated)'

const REFUAH_PAGE = /https:\/\/refuah\.com\/hospitals\/[A-Za-z0-9]+/
const isRefuahPage = (v) => typeof v === 'string' && REFUAH_PAGE.test(v)

/** The field a page keeps a hospital's Refuah page in, as
 *  src/lib/refuahMatch.ts chooses it (refuahLinkField): the link field one
 *  of its hospitals already has a Refuah page in, else its one link field
 *  shown as a line in the listing; null when neither says. */
export function linkFieldOf(fields, hospitals) {
  const links = (fields ?? []).filter((f) => f.type === 'url')
  const used = links.find((f) => hospitals.some((h) => isRefuahPage((h.details ?? {})[f.key])))
  if (used) return used.key
  const lines = links.filter((f) => f.linkInDetails)
  return lines.length === 1 ? lines[0].key : null
}

/** What would be written: for each waiting suggestion of the watch's with
 *  a Refuah page in its note and an empty link field, its id, name, the
 *  field and the page. `fieldOf(category)`: that page's field, or null. */
export function planLinks(submissions, fieldOf) {
  const out = []
  for (const s of submissions) {
    if (s.status !== 'pending' || s.operation !== 'create' || s.submitted_by?.name !== REFUAH_WATCH_NAME) continue
    const key = fieldOf(s.payload?.category)
    const page = String(s.note ?? '').match(REFUAH_PAGE)?.[0]
    if (!key || !page) continue
    const details = s.payload?.details ?? {}
    if (typeof details[key] === 'string' && details[key].trim()) continue
    out.push({ id: s.id, name: s.payload?.name ?? '', key, page, payload: { ...s.payload, details: { ...details, [key]: page } } })
  }
  return out
}

async function main() {
  const APPLY = process.argv.includes('--apply')
  const PROD = process.argv.includes('--prod')
  const community = process.argv.find((a) => a.startsWith('--community='))?.slice('--community='.length)
  if (!community) {
    console.error('Needs --community=<its address>.')
    process.exit(1)
  }
  const url = PROD ? process.env.PROD_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = PROD ? (APPLY ? liveWriteKey() : process.env.PROD_SUPABASE_READ_KEY) : process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error(PROD ? (APPLY ? 'Needs PROD_SUPABASE_URL, and the write key from the Keychain (jtg-prod-write, the owner clicks Allow) or PROD_SUPABASE_SERVICE_ROLE_KEY given for this one run: it writes to live.' : 'Needs PROD_SUPABASE_URL and PROD_SUPABASE_READ_KEY.') : 'Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.')
    process.exit(1)
  }
  const db = createClient(url, key)
  console.log(`\nTarget:  ${PROD ? 'PRODUCTION' : 'dev/test'}`)
  console.log(`Project: ${url}`)
  console.log(APPLY ? 'Mode:    APPLY (writing)\n' : 'Mode:    dry run (pass --apply to write)\n')

  const { data: waiting, error } = await db.from('submission').select('id,status,operation,payload,note,submitted_by').eq('community_id', community).eq('status', 'pending').eq('operation', 'create')
  if (error) {
    console.error(`Could not read ${community}'s waiting suggestions: ${error.message}`)
    process.exit(1)
  }
  const { data: pages } = await db.from('category').select('id,fields').eq('community_id', community)
  const { data: places } = await db.from('resource').select('category,details').eq('community_id', community).eq('status', 'approved')
  const fieldOf = (category) => {
    const page = (pages ?? []).find((p) => p.id === category)
    return page ? linkFieldOf(page.fields, (places ?? []).filter((r) => r.category === category)) : null
  }
  const plan = planLinks(waiting ?? [], fieldOf)
  if (!plan.length) return console.log('Nothing to change: no waiting suggestion of the Refuah watch lacks its link.')
  for (const p of plan) console.log(`  ${p.name}\n     ${p.key}: (empty) -> ${p.page}`)
  if (!APPLY) return console.log(`\n${plan.length} waiting suggestion${plan.length === 1 ? '' : 's'} would get the Refuah link. Nothing else of them changes; no place is changed.`)
  let wrote = 0
  for (const p of plan) {
    // Only while it still waits: one approved or turned down meanwhile is left.
    const { data, error: writeError } = await db.from('submission').update({ payload: p.payload }).eq('id', p.id).eq('status', 'pending').select('id')
    if (writeError) {
      console.error(`Could not write ${p.name}: ${writeError.message}`)
      process.exit(1)
    }
    wrote += data?.length ?? 0
  }
  console.log(`\nWrote the Refuah link onto ${wrote} of ${plan.length}.`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()
