// Half of Philly's Food places had no Short Description (the user, Dec 7:
// "you can probably run through them and give a short description similar
// to how the others are"). These were drafted from each listing's own data
// (store type, meat/dairy, dishes, Google's description), read by the user
// in chat, and are written only where the place has none: a description an
// admin wrote is never replaced.
//
//   node --env-file=.env.local scripts/food-short-descriptions.mjs                 # dry run, dev/test
//   node --env-file=.env.local scripts/food-short-descriptions.mjs --apply         # write, dev/test
//   node --env-file=.env.local scripts/food-short-descriptions.mjs --prod          # dry run, production
//   node --env-file=.env.local scripts/food-short-descriptions.mjs --prod --apply  # write, production
//
// Production only with --prod, and only with the user's go-ahead. Writes
// nothing without --apply.

import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { readLiveWithReadKey } from './liveReadKey.mjs'
import { liveWriteKey } from './liveWriteKey.mjs'

readLiveWithReadKey()

const COMMUNITY = 'philly'
const CATEGORY = 'restaurant'
const FIELD = 's'

export const DRAFTS = {
  'A La Karte': 'Meat Catering',
  'Authentic Kosher Chinese & Catering': 'Chinese Food Delivery',
  'Ben & Jerry’s': 'Ice Cream Shop',
  'Center City Pretzel Co.': 'Soft Pretzel Bakery',
  Chalavita: 'Dairy Catering',
  'Cheezy Vegan Cafe & Comfort Food Lab': 'Vegan Comfort Food',
  'Cherry Grill': 'Chinese & American Grill',
  'Daniel Israel Kosher Catering': 'Kosher Catering',
  'Deluxe Kosher Catering Philadelphia': 'Meat Catering',
  "Diane's La Patisserie": 'Pastry Shop',
  'Espresso Cafe & Sushi Bar': 'Dairy Cafe & Sushi',
  "Gelbstein's Bakery": 'Bakery Delivery',
  'House of Kosher': 'Kosher Market & Catering',
  'I Want Moore Bakery': 'Bakery & Pastries',
  'Insomnia Cookies': 'Late-Night Cookie Shop',
  'Joy Cafe': 'Breakfast & Lunch Cafe',
  'Judah Mediterranean Grille': 'Middle Eastern Grill',
  "Lipkin's Deli & Bakery": 'Deli & Bakery',
  'LUHV Factory & Vegan Bistro': 'Vegan Fast Food',
  "Mia's Meals - Falafel Bar - Kosher Vegan": 'Vegan Falafel Bar',
  "Mike's Chicken - Kosher": 'Fried Chicken',
  "Miss Rachel's Pantry": 'Vegan Prix Fixe Dining',
  'Nanas Kitchen & Catering LLC': 'Dairy Cafe & Catering',
  'New York Bagel Bakery': 'Bagel Shop',
  'Nothing Bundt Cakes': 'Bundt Cake Bakery',
  'Playa Bowls': 'Acai Bowls & Smoothies',
  'PLNT Burger': 'Vegan Burger Shop',
  'Primo Water Ice of Short Hills': 'Water Ice Shop',
  "Rita's Italian Ice & Frozen Custard": 'Italian Ice & Custard',
  'Rivka Cakes': 'Cakes & Desserts',
  "Roling's Bakery": 'Bagel & Challah Bakery',
  'Savvati Gourmet': 'Meat Catering',
  "Shlomo's Kosher Meat & Fish Market": 'Meat & Fish Delivery',
  Southside: 'BBQ Delivery',
  'Star of David Kosher Grill': 'Grill & Catering',
  "Stephen's Cafe": 'Dairy Cafe & Bakery',
  'Tasty Twisters Bakery': 'Soft Pretzel Bakery',
  'That Sushi Spot - Lakewood': 'Sushi Delivery',
  'The Bagel Spot': 'Bagel Shop',
  'The Sweet Trading Company': 'Chocolate & Candy Shop',
  'Wricley Nut Products Co': 'Nuts & Dried Fruit',
  'Zevi’s Bakery': 'Challah, Friday Pickup',
}

/** The writes: each place with no description that has a draft, and the
 *  drafts that matched no such place (a renamed listing, or one that has
 *  gained a description since).
 *  @param {{ id: unknown, name: string, details?: Record<string, unknown> }[]} places
 *  @param {Record<string, string>} [drafts] */
export function plan(places, drafts = DRAFTS) {
  const used = new Set()
  const writes = []
  for (const p of places) {
    const draft = drafts[p.name]
    if (!draft) continue
    used.add(p.name)
    if (String(p.details?.[FIELD] ?? '').trim()) continue
    writes.push({ id: p.id, name: p.name, details: { ...p.details, [FIELD]: draft } })
  }
  return { writes, unmatched: Object.keys(drafts).filter((n) => !used.has(n)) }
}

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

  const { data: places, error } = await db.from('resource').select('id,name,details').eq('community_id', COMMUNITY).eq('category', CATEGORY).eq('status', 'approved').order('name')
  if (error) {
    console.error(`Could not read places: ${error.message}`)
    process.exit(1)
  }
  const { writes, unmatched } = plan(places)
  for (const w of writes) console.log(`  ${w.name.padEnd(42)} → ${w.details[FIELD]}`)
  if (unmatched.length) console.log(`\nNo place without a description by these names (left alone): ${unmatched.join(', ')}`)
  if (!APPLY) return console.log(`\n${writes.length} place(s) would get a Short Description.`)
  for (const w of writes) {
    const { error: writeError } = await db.from('resource').update({ details: w.details }).eq('id', w.id)
    if (writeError) {
      console.error(`Could not write ${w.name}: ${writeError.message}`)
      process.exit(1)
    }
  }
  console.log(`\nWrote ${writes.length} place(s). The site keeps its cached copy until a redeploy`)
  console.log('or an admin save (POST /api/admin/revalidate).')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()
