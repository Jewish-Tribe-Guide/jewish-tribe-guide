// "Not everything here is kosher" read as "not kosher", when at most places
// it's only the drinks (the user, Dec 7). A hechsher's caveat now asks which
// isn't certified, drinks or food, and a row says "Some drinks not
// certified". This adds that question to every page whose hechsher asks
// "Everything here is kosher?" without it, right after that question, and
// picks drinks or food for each place already marked, from its own note.
// The pick is the run's guess, shown in the dry run for a person to check.
//
//   node --env-file=.env.local scripts/caveat-drinks-or-food.mjs                 # dry run, dev/test
//   node --env-file=.env.local scripts/caveat-drinks-or-food.mjs --apply         # write, dev/test
//   node --env-file=.env.local scripts/caveat-drinks-or-food.mjs --prod          # dry run, production
//   node --env-file=.env.local scripts/caveat-drinks-or-food.mjs --prod --apply  # write, production
//
// Production only with --prod, and only with the user's go-ahead. Writes
// nothing without --apply.

import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { readLiveWithReadKey } from './liveReadKey.mjs'
import { liveWriteKey } from './liveWriteKey.mjs'

readLiveWithReadKey()

// As src/lib/kosherQuestions.ts asks it.
const kindQuestion = (key, flagKey) => ({
  key,
  label: 'Which isn’t certified?',
  type: 'select',
  renderAs: 'hidden',
  showIf: { field: flagKey, equals: true },
  options: [
    { value: 'drinks', label: 'Drinks' },
    { value: 'food', label: 'Food' },
  ],
})

/** A page's fields with drinks-or-food after each caveat's yes/no that
 *  lacks it, or null if none does. Returns the kind field's key per
 *  caveat's flag too. */
export function planFields(fields) {
  const kinds = new Map()
  let next = fields
  for (const f of fields) {
    if (!f.caveat || f.caveat.kindField || !fields.some((o) => o.key === f.caveat.flagField)) continue
    const taken = new Set(next.map((o) => o.key))
    let key = 'kosherPartialKind'
    for (let n = 2; taken.has(key); n++) key = `kosherPartialKind${n}`
    kinds.set(f.caveat.flagField, key)
    next = next.flatMap((o) => (o.key === f.key ? [{ ...o, caveat: { ...o.caveat, kindField: key } }] : o.key === f.caveat.flagField ? [o, kindQuestion(key, o.key)] : [o]))
  }
  return kinds.size ? { fields: next, kinds } : null
}

const DRINKS = /\b(drinks?|beverages?|alcohol(ic)?|beers?|wines?|liquors?|spirits|cocktails?|sodas?|bar)\b/i

/** Drinks when the place's own note is about drinks, food otherwise. */
export const guessKind = (note) => (DRINKS.test(String(note ?? '')) ? 'drinks' : 'food')

async function main() {
  const APPLY = process.argv.includes('--apply')
  const PROD = process.argv.includes('--prod')
  const url = PROD ? process.env.PROD_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = PROD ? (APPLY ? liveWriteKey() : process.env.PROD_SUPABASE_READ_KEY) : process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error(PROD ? (APPLY ? 'Needs PROD_SUPABASE_URL, and the write key from the Keychain (jtg-prod-write, the owner clicks Allow) or PROD_SUPABASE_SERVICE_ROLE_KEY given for this one run: it writes to live, so the key is not kept in .env.local (AGENTS.md).' : 'Needs PROD_SUPABASE_URL and PROD_SUPABASE_READ_KEY (the dry run only reads).') : 'Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.')
    process.exit(1)
  }
  const db = createClient(url, key)
  console.log(`\nTarget:  ${PROD ? 'PRODUCTION' : 'dev/test'}`)
  console.log(`Project: ${url}`)
  console.log(APPLY ? 'Mode:    APPLY (writing)\n' : 'Mode:    dry run (pass --apply to write)\n')
  const fail = (what, error) => {
    console.error(`${what}: ${error.message}`)
    process.exit(1)
  }

  const { data: categories, error } = await db.from('category').select('id,community_id,fields')
  if (error) fail('Could not read categories', error)

  const pages = []
  const places = []
  for (const c of categories) {
    const plan = planFields(c.fields ?? [])
    if (!plan) continue
    console.log(`${c.community_id} / ${c.id}: adds "Which isn’t certified?" (${[...plan.kinds.values()].join(', ')})`)
    pages.push({ match: { id: c.id, community_id: c.community_id }, fields: plan.fields })
    const { data: rows, error: placeError } = await db.from('resource').select('id,name,details').eq('category', c.id).eq('community_id', c.community_id)
    if (placeError) fail(`Could not read ${c.community_id}/${c.id}'s places`, placeError)
    const caveats = c.fields.filter((f) => f.caveat && plan.kinds.has(f.caveat.flagField))
    for (const p of rows) {
      for (const f of caveats) {
        if (!p.details?.[f.caveat.flagField]) continue
        const kindKey = plan.kinds.get(f.caveat.flagField)
        if (p.details[kindKey]) continue
        const note = p.details[f.caveat.noteField]
        const kind = guessKind(note)
        console.log(`  ${kind.padEnd(6)} ${p.name}${note ? `: “${String(note).trim()}”` : ' (no note)'}`)
        places.push({ id: p.id, details: { ...p.details, [kindKey]: kind } })
      }
    }
  }

  if (!pages.length) return console.log('Nothing to change.')
  if (!APPLY) return console.log(`\n${pages.length} page(s) and ${places.length} place(s) would change.`)
  for (const w of pages) {
    const { error: writeError } = await db.from('category').update({ fields: w.fields }).match(w.match)
    if (writeError) fail(`Could not write ${w.match.community_id}/${w.match.id}`, writeError)
  }
  for (const p of places) {
    const { error: writeError } = await db.from('resource').update({ details: p.details }).eq('id', p.id)
    if (writeError) fail(`Could not write place ${p.id}`, writeError)
  }
  console.log(`\nWrote ${pages.length} page(s) and ${places.length} place(s). The site keeps its cached copy until a redeploy`)
  console.log('or POST /api/admin/revalidate with an admin token.')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()
