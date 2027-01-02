import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'

// ─────────────────────────────────────────────────────────────────────────────
// A message sent with Tell us that the reader found isn't an update (tracker
// 115, board A1) is feedback: it shows on To do under Feedback, its words
// as the row's name, and Done there marks the kept message done. Done used
// to PATCH /api/admin/responses/<id>, which knows nothing of a sent message,
// so the row came back on the next load. The message is made for the test
// and deleted after.
// ─────────────────────────────────────────────────────────────────────────────

function getAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

const words = `E2E thank you for the site ${randomUUID().slice(0, 8)}`
let id = ''

test.beforeAll(async () => {
  const { data, error } = await getAdminClient()
    .from('sent_message')
    .insert({ community_id: TEST_COMMUNITY, text: words, status: 'left', left_for_admin: ['Not an update: kind words.'], submission_ids: [] })
    .select('id')
    .single()
  if (error || !data) throw new Error(`Could not seed the message: ${error?.message}`)
  id = data.id
})

test.afterAll(async () => {
  if (id) await getAdminClient().from('sent_message').delete().eq('id', id)
})

test('a Tell us message read as feedback is on To do, and Done marks it done', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`/${TEST_COMMUNITY}/admin`)
  const row = page.getByRole('button', { name: `Open The site, Feedback · “${words}”` })
  await expect(row).toBeVisible({ timeout: 30_000 })
  await row.click()
  const place = page.getByTestId('todo-place')
  await expect(place).toContainText(words)
  await place.getByRole('button', { name: 'Done', exact: true }).click()
  await expect
    .poll(async () => (await getAdminClient().from('sent_message').select('status').eq('id', id).single()).data?.status)
    .toBe('done')
  await page.reload()
  await expect(page.getByTestId('todo-places').or(page.getByText('None here.')).first()).toBeVisible({ timeout: 30_000 })
  await expect(row).toHaveCount(0)
})
