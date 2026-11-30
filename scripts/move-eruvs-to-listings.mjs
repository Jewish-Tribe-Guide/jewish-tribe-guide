// Copies each eruv from the old `eruv` table into its community's Eruv page
// as a listing (tracker 110, step 2; the conversion is eruvListing.mjs).
//
//   node --env-file=.env.local scripts/move-eruvs-to-listings.mjs            # dev, dry run
//   node --env-file=.env.local scripts/move-eruvs-to-listings.mjs --apply    # dev
//   node --env-file=.env.local scripts/move-eruvs-to-listings.mjs --prod     # live, dry run
//   node --env-file=.env.local scripts/move-eruvs-to-listings.mjs --prod --apply   # live: only with the user's yes
//
// It writes the listings and adds the Status and Map fields to each Eruv page. The
// eruv table is left as it is: it's dropped later, on its own, with the
// user's yes. An eruv already copied (its listing's id is made from the
// old one) is left alone: once the site reads the listings, the watches
// write there, and copying again would put back the table's older
// readings. Add --again to copy over it anyway. A dry run prints what it would write and changes nothing.
// Migration 123 should have run first (the readings are the site's keys);
// without it the copy still works, the readings are just ordinary keys.

import { createClient } from '@supabase/supabase-js'
import { eruvPageFields, eruvRowToListing } from './eruvListing.mjs'

const prod = process.argv.includes('--prod')
const apply = process.argv.includes('--apply')
const again = process.argv.includes('--again')
const url = prod ? process.env.PROD_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL
const key = prod ? process.env.PROD_SUPABASE_SERVICE_ROLE_KEY : process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error(`Missing the ${prod ? 'PROD_SUPABASE_*' : 'NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY'} settings.`)
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false } })
console.log(`${prod ? 'LIVE' : 'dev'} (${new URL(url).host}), ${apply ? 'WRITING' : 'dry run'}\n`)

const fail = (what, error) => {
  console.error(`${what}: ${error.message}`)
  process.exit(1)
}

const { data: eruvim, error: eruvError } = await db.from('eruv').select('*').order('community_id').order('name')
if (eruvError) fail('Reading the eruv table', eruvError)
const { data: pages, error: pageError } = await db.from('category').select('community_id, id, label, fields').eq('kind', 'eruv')
if (pageError) fail('Reading the Eruv pages', pageError)

for (const community of [...new Set(eruvim.map((e) => e.community_id))]) {
  const page = pages.find((p) => p.community_id === community)
  const theirs = eruvim.filter((e) => e.community_id === community)
  if (!page) {
    console.log(`${community}: ${theirs.length} eruv(s) but no Eruv page. Skipped.`)
    continue
  }
  const fields = eruvPageFields(page.fields)
  const added = fields.filter((f) => !(page.fields ?? []).some((g) => g.key === f.key)).map((f) => f.label)
  console.log(`${community}: Eruv page "${page.label}" (${page.id})${added.length ? `, adds fields ${added.join(', ')}` : ''}`)

  const listings = theirs.map((e) => eruvRowToListing(e, page.id))
  const { data: there, error: thereError } = await db.from('resource').select('id').in('id', listings.map((l) => l.id))
  if (thereError) fail('Reading the listings', thereError)
  for (const l of listings) {
    const d = l.details
    console.log(
      `  ${!there.some((t) => t.id === l.id) ? 'add   ' : again ? 'again ' : 'keep  '} ${l.name} (${l.id}, ${l.status})` +
        ` · status ${d.eruvStatus?.page ?? (d.eruvStatus?.email ? `emails from ${d.eruvStatus.email}` : 'none')}` +
        ` · read ${d.eruvRead?.eruvStatus?.status ?? 'never'}` +
        ` · map ${d.eruvMap ? `${(JSON.stringify(d.lineRead?.eruvMap?.file ?? null).length / 1024).toFixed(1)} KB` : 'none'}` +
        `${d.eruvMap?.leaveOut ? `, leaves off ${d.eruvMap.leaveOut.length}` : ''}`,
    )
  }
  if (!apply) continue

  if (added.length) {
    const { error } = await db.from('category').update({ fields }).eq('community_id', community).eq('id', page.id)
    if (error) fail(`Adding the fields to ${page.id}`, error)
  }
  const writes = listings.filter((l) => again || !there.some((t) => t.id === l.id))
  const { error } = writes.length ? await db.from('resource').upsert(writes, { onConflict: 'id' }) : { error: null }
  if (error) fail(`Writing ${community}'s eruv listings`, error)
  console.log(`  written: ${writes.length}`)
}

if (!apply) console.log('\nNothing written. Add --apply to write.')
else console.log('\nDone. The site caches listings for hours: POST /api/admin/revalidate, or redeploy, to see them at once.')
