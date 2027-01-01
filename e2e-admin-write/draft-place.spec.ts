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
        draft: { given: website, sources: { address: { from: 'google' }, website: { from: 'sender' } }, look: [{ key: 'place', label: 'Google Maps', why: 'Is this the right “E2E Shul”?', kind: 'doubt' }, { key: 'denomination', label: 'Denomination', why: 'Its site doesn’t say', kind: 'blank' }] },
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

test('a drafted place is one listing: what to check in its row, a blank “Not found” and filled there, and Add puts it on the guide', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openAdmin(page, `/${TEST_COMMUNITY}/admin?open=${submissionId}`)
  const count = page.getByText(/1 to check/).filter({ visible: true })
  await expect(count).toBeVisible()
  const address = page.getByTestId('editor-row-contact:address')
  await expect(address).toContainText('Is this the right “E2E Shul”?')
  const denomination = page.getByRole('button', { name: /^Denomination / })
  await expect(denomination).toContainText('Not found')
  await page.screenshot({ path: 'test-results/found-open.png', fullPage: true })

  await address.click()
  await page.screenshot({ path: 'test-results/found-row.png' })
  // The open row is an entry in the history: Back closes it, still asking.
  await expect(page).toHaveURL(/step=/)
  await page.goBack()
  await expect(page).not.toHaveURL(/step=/)
  await expect(address).toContainText('Is this the right')
  await address.click()
  await page.getByRole('button', { name: 'Yes, this is it' }).click()
  await expect(count).toHaveCount(0)

  await denomination.click()
  await expect(page.getByTestId('draft-note')).toContainText('Its site doesn’t say')
  const open = page.getByTestId(/^editor-open-/)
  await open.getByRole('combobox').selectOption('Conservative')
  await open.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(denomination).toContainText('Conservative')
  await page.screenshot({ path: 'test-results/found-checked.png', fullPage: true })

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

// Baron Hirsch of Memphis (Jan 1), its times as they were found: only dated
// ones, which the opened place left out, saying "Not found".
test('a found shul with only dated times shows them, this week’s and next week’s', async ({ page }) => {
  const shul = `E2E Dated Shul ${run}`
  const m = (tefillah: string, time: string, ...on: string[]) => ({ id: randomUUID(), tefillah, time, on })
  const week = (from: string, to: string, part: string, minyanim: object[]) => ({ id: randomUUID(), kind: 'week', mode: 'replace', name: 'Times', from, to, parts: [part], whole: true, postedBy: 'website', postedAt: '2026-12-31T20:32:01.388Z', minyanim })
  const details = {
    website,
    minyanim: [],
    minyanim_schedules: [
      week('2026-12-31', '2027-01-01', 'weekdays', [m('shacharis', '6:25am', '2026-12-31'), m('mincha_maariv', '4:40pm', '2026-12-31'), m('shacharis', '7:00am', '2027-01-01')]),
      week('2027-01-01', '2027-01-02', 'shabbos', [m('shacharis', '9:00am', '2027-01-02'), m('mincha', '4:35pm', '2027-01-02')]),
      week('2027-01-03', '2027-01-06', 'weekdays', [m('shacharis', '8:00am', '2027-01-03'), m('mincha_maariv', '4:50pm', '2027-01-03', '2027-01-04')]),
    ],
  }
  const { data, error } = await db()
    .from('submission')
    .insert({
      community_id: TEST_COMMUNITY, operation: 'create', target_type: 'listing', target_id: null, note: null, status: 'pending', submitted_by: null,
      payload: { category: 'synagogue', name: shul, anchorId: 'community', distance: null, address: '2 Test St, Philadelphia, PA', phone: '', details, geo: { lat: 39.95, lng: -75.16 }, source: { readBy: 'ai', from: 'a website you gave' }, draft: { given: website, sources: {}, look: [{ key: 'minyanim', label: 'Davening Times', why: 'Its site posts each week’s times and no usual schedule', kind: 'blank' }] } },
    })
    .select('id')
    .single()
  if (error || !data) throw new Error(`Could not file the draft: ${error?.message}`)
  try {
    await page.clock.setFixedTime(new Date('2027-01-01T12:00:00-05:00'))
    await page.setViewportSize({ width: 390, height: 844 })
    await openAdmin(page, `/${TEST_COMMUNITY}/admin?open=${data.id}`)
    const thisWeek = page.getByTestId('editor-row-minyans:this_week')
    await expect(thisWeek).toContainText('6:25')
    await expect(page.getByTestId('editor-row-minyans:next_week')).toContainText('4:50')
    await expect(page.getByTestId(/^editor-row-minyans/).filter({ hasText: 'Not found' })).toHaveCount(0)
    await page.screenshot({ path: 'test-results/dated-open.png' })
    await thisWeek.click()
    await expect(page.getByText('9:00').first()).toBeVisible()
    // Friday morning is the weekdays', beside the Shabbos times.
    await expect(page.getByText('7:00').first()).toBeVisible()
    await expect(page.getByText('New', { exact: true })).toHaveCount(0)
    await page.screenshot({ path: 'test-results/dated-week.png', fullPage: true })
  } finally {
    await db().from('submission').delete().eq('id', data.id)
  }
})
