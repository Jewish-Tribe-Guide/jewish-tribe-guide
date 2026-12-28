import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'
import { openAdmin } from '../e2e/helpers'

// ─────────────────────────────────────────────────────────────────────
// A place the site drafted itself (Dec 24; placeDraftRun.ts), from the
// admin's side. The reading needs Google and the AI, which the test server
// has neither of, so the draft is filed here as the route files it, and
// the route's answer to the box is stood in for. What only a real browser
// and a real database show: the draft's screen in To do, a blank filled
// from its row, and "Add to the guide" putting the place on the guide with
// none of the draft's own notes on the listing. The place is made for the
// test and deleted after.
// ─────────────────────────────────────────────────────────────────────

const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const run = randomUUID().slice(0, 8)
const name = `E2E Drafted Shul ${run}`
const website = `https://e2e-draft-${run}.example/`
let submissionId = ''

test.beforeAll(async () => {
  const { data, error } = await db()
    .from('submission')
    .insert({
      community_id: TEST_COMMUNITY,
      operation: 'create',
      target_type: 'listing',
      target_id: null,
      payload: {
        category: 'synagogue',
        name,
        anchorId: 'community',
        distance: null,
        address: '1 Test St, Philadelphia, PA',
        phone: '',
        details: { website },
        geo: { lat: 39.95, lng: -75.16 },
        source: { readBy: 'ai', from: 'a website you gave', note: `You gave: ${website}` },
        draft: { given: website, sources: { address: { from: 'google' }, website: { from: 'sender' } }, look: [{ key: 'denomination', label: 'Denomination', why: 'Its site doesn’t say', kind: 'blank' }] },
      },
      note: null,
      status: 'pending',
      submitted_by: null,
    })
    .select('id')
    .single()
  if (error || !data) throw new Error(`Could not file the draft: ${error?.message}`)
  submissionId = data.id
})

test.afterAll(async () => {
  await db().from('resource').delete().eq('community_id', TEST_COMMUNITY).eq('name', name)
  if (submissionId) await db().from('submission').delete().eq('id', submissionId)
})

test('a drafted place: what to look at first, a blank filled from its row, and Add puts it on the guide', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openAdmin(page, `/${TEST_COMMUNITY}/admin?open=${submissionId}`)
  const head = page.getByTestId('draft-headline')
  await expect(head).toContainText('1 to look at')
  await expect(head).toContainText('The other 2 are from its site and Google')
  const look = page.getByTestId('draft-look')
  await expect(look).toHaveCount(1)
  await expect(look).toContainText('Denomination')
  await expect(look).toContainText('Its site doesn’t say')
  // The rest is folded until asked for.
  const listing = page.getByTestId('draft-listing')
  await expect(listing).toBeHidden()

  // Its row opens in the listing, to fill.
  await look.getByRole('button').click()
  await expect(listing).toBeVisible()
  await listing.getByRole('combobox').selectOption('Conservative')
  await listing.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(head).toContainText('Nothing to look at')
  await expect(look).toHaveCount(0)

  await page.getByRole('group', { name: 'Decide' }).getByRole('button', { name: 'Add to the guide' }).click()
  await expect
    .poll(async () => {
      const { data } = await db().from('resource').select('status, details').eq('community_id', TEST_COMMUNITY).eq('name', name).maybeSingle()
      return data ? { status: data.status, denomination: (data.details as Record<string, unknown>).denomination, website: (data.details as Record<string, unknown>).website, draft: 'draft' in (data.details as object) } : null
    })
    .toEqual({ status: 'approved', denomination: 'Conservative', website, draft: false })
})

test('Add’s box: what was sent says it’s being read, and still does after a reload', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  let sent: unknown = null
  await page.route('**/api/admin/drafts*', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { look?: boolean }
      // The look before sending (the green line): a place's own site.
      if (body.look) return route.fulfill({ json: { ok: true, look: { kind: 'place', by: 'website', name: 'A Made-up Place' } } })
      sent = body
      return route.fulfill({ json: { ok: true, state: 'reading', name: 'A Made-up Place' } })
    }
    return route.fulfill({ json: { ok: true, drafts: [] } })
  })
  // Boards N2 and M2 (Dec 24): the two ways, then the guide's form.
  await openAdmin(page, `/${TEST_COMMUNITY}/admin/places?add=`)
  await page.getByRole('button', { name: /^Have the guide add it/ }).click()
  await expect.poll(() => new URL(page.url()).search).toBe('?add=&how=guide')
  const box = page.getByRole('textbox', { name: 'What is it?' })
  await box.fill('madeup.example')
  // What it's taken for, before it's sent.
  await expect(page.getByTestId('add-look')).toHaveText('A place · A Made-up Place')
  await page.getByRole('textbox', { name: 'Anything we should know?' }).fill('They moved in June')
  await page.getByRole('button', { name: 'Add it' }).click()
  const row = page.getByTestId('sent-row')
  await expect(row).toHaveAttribute('data-state', 'reading')
  await expect(row).toContainText('A Made-up Place')
  expect(sent).toEqual({ given: 'madeup.example', note: 'They moved in June' })
  await page.reload()
  await expect(page.getByTestId('sent-row')).toHaveAttribute('data-state', 'reading')
})
