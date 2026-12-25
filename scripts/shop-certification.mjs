// A kosher supermarket has a certifier too (the Vaad of the Five Towns
// lists Gourmet Glatt and KolSave), and the page of shops had nowhere to
// say who (the user, Dec 24: "Build both"). This adds a Kosher
// Certification choice to a page of shops, shown only for a store that is
// a kosher store, with the same choices as the guide's other
// certification field, so a certifier's list can put its shops there.
//
// A page of shops is known by its fields, never its name: a counted list
// of goods (not dishes) that stands in for one of a choice's answers
// (`countReplacesKey`). That choice is the gate; its answer that isn't
// the goods' one is "a kosher store".
//
//   node --env-file=.env.local scripts/shop-certification.mjs --community=philly                 # dry run, dev/test
//   node --env-file=.env.local scripts/shop-certification.mjs --community=philly --apply         # write, dev/test
//   node --env-file=.env.local scripts/shop-certification.mjs --community=philly --prod          # dry run, production
//   node --env-file=.env.local scripts/shop-certification.mjs --community=philly --prod --apply  # write, production
//
// Production only with --prod, and only with the user's go-ahead. Writes
// nothing without --apply. Changes no place: only the page's fields.

import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { readLiveWithReadKey } from './liveReadKey.mjs'
import { liveWriteKey } from './liveWriteKey.mjs'

readLiveWithReadKey()

const isHechsher = (f) => f.type === 'select' && (f.holds === 'hechsher' || f.key === 'kosherCert')
const isDishes = (f) => String(f.countLabel ?? '').trim().toLowerCase().split(/\s+/).at(-1) === 'dish'

/** A page of shops' fields with a certification choice after its gate, or
 *  null: not a page of shops, it has one already, or its gate can't be
 *  told. `choices`: the guide's other certification field's options.
 *  Returns the gate and the answer the field shows for, to be said. */
export function planFields(fields, choices = []) {
  if (fields.some(isHechsher)) return null
  const goods = fields.find((f) => f.type === 'tags' && f.showCountInHeader && !isDishes(f) && f.countReplacesKey)
  const gate = goods && fields.find((f) => f.key === goods.countReplacesKey && f.type === 'select')
  const answers = gate?.options ?? []
  // Two answers, one of them the goods': the other is the kosher store.
  if (!gate || answers.length !== 2) return null
  const words = (s) => String(s).toLowerCase().match(/[a-z]+/g) ?? []
  const goodsWords = new Set(words(goods.label).concat(words(goods.countLabel ?? '')))
  const score = (o) => words(o.label).filter((w) => goodsWords.has(w) && w !== 'kosher').length
  const [a, b] = answers
  if (score(a) === score(b)) return null
  const store = score(a) < score(b) ? a : b
  const taken = new Set(fields.map((f) => f.key))
  let key = 'kosherCert'
  for (let n = 2; taken.has(key); n++) key = `kosherCert${n}`
  const field = { key, type: 'select', holds: 'hechsher', label: 'Kosher Certification', renderAs: 'badge', allowOther: true, filterable: true, options: choices.map((o) => ({ value: o.value, label: o.label })), showIf: { field: gate.key, equals: store.value } }
  return { fields: fields.flatMap((f) => (f.key === gate.key ? [f, field] : [f])), gate: gate.label, when: store.label, key }
}

async function main() {
  const APPLY = process.argv.includes('--apply')
  const PROD = process.argv.includes('--prod')
  const community = process.argv.find((a) => a.startsWith('--community='))?.split('=')[1]
  if (!community) {
    console.error('Say which community: --community=<its address>.')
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

  const { data: categories, error } = await db.from('category').select('id,community_id,label,fields').eq('community_id', community)
  if (error) {
    console.error(`Could not read ${community}'s pages: ${error.message}`)
    process.exit(1)
  }
  const choices = categories.flatMap((c) => c.fields ?? []).find(isHechsher)?.options ?? []
  const pages = []
  for (const c of categories) {
    const plan = planFields(c.fields ?? [], choices)
    if (!plan) continue
    console.log(`${c.community_id} / ${c.id} "${c.label}": adds "Kosher Certification" (${plan.key}) after "${plan.gate}", shown only for "${plan.when}", with ${choices.length} choice(s): ${choices.map((o) => o.label).join(', ') || 'none yet'}`)
    pages.push({ match: { id: c.id, community_id: c.community_id }, fields: plan.fields })
  }
  if (!pages.length) return console.log('Nothing to change: no page of shops lacks one.')
  if (!APPLY) return console.log(`\n${pages.length} page(s) would change. No place is changed.`)
  for (const w of pages) {
    const { error: writeError } = await db.from('category').update({ fields: w.fields }).match(w.match)
    if (writeError) {
      console.error(`Could not write ${w.match.community_id}/${w.match.id}: ${writeError.message}`)
      process.exit(1)
    }
  }
  console.log(`\nWrote ${pages.length} page(s). The site keeps its cached copy until a redeploy`)
  console.log('or POST /api/admin/revalidate with an admin token.')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()
