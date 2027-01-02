import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'
import { openAdmin } from '../e2e/helpers'
import { madeByTests } from '../e2e/testMadePages'

// A newsletter found on a shul's website (page E, board 3): its row on To do,
// the community's address and their form, and "I signed up", which takes it
// off for good. The shul and the find are the test's own, deleted after.

test('a shul’s newsletter is offered on To do, and stays answered', async ({ page }) => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: cats } = await db.from('category').select('id, fields').eq('community_id', TEST_COMMUNITY)
  const shuls = (cats ?? []).find((c) => !madeByTests(c) && (c.fields as { type: string }[] | null)?.some((f) => f.type === 'minyanim'))
  expect(shuls, 'the seed has a category with minyan times').toBeTruthy()
  const name = `Newsletter Shul ${randomUUID().slice(0, 6)}`
  const { data: shul, error } = await db
    .from('resource')
    .insert({ community_id: TEST_COMMUNITY, category: shuls!.id, name, address: '1 Made Up St', status: 'approved', details: { website: 'https://newsletter-shul.example/' } })
    .select('id')
    .single()
  expect(error).toBeNull()
  const look = { community_id: TEST_COMMUNITY, kind: 'newsletter', target_id: shul!.id }
  try {
    expect((await db.from('look_again').insert({ ...look, tried_at: new Date().toISOString(), found: { form: 'https://eepurl.com/made-up', at: new Date().toISOString() } })).error).toBeNull()
    // Written straight to the database, so the cached list is told.
    await openAdmin(page, `/${TEST_COMMUNITY}/admin`)
    const told = await page.evaluate(async () => {
      const key = Object.keys(localStorage).find((k) => /^sb-.+-auth-token$/.test(k))
      const token = key ? (JSON.parse(localStorage.getItem(key)!) as { access_token?: string }).access_token : undefined
      return (await fetch('/api/admin/revalidate', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })).status
    })
    expect(told).toBe(200)
    const row = page.getByRole('button', { name: new RegExp(`^Open ${name}`) })
    await expect(async () => {
      await page.reload()
      // The row alone can come first, for Google's check, which reads the
      // database; the offer reads the cached list.
      await expect(row).toContainText('Has a newsletter', { timeout: 5_000 })
    }).toPass({ timeout: 30_000 })
    // The shul isn't on Google either, so its row stays for that once this is
    // answered.
    await row.click()
    await expect(page.getByText(`${TEST_COMMUNITY}@guide.test`)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Open their sign-up form' })).toHaveAttribute('href', 'https://eepurl.com/made-up')
    await page.getByRole('button', { name: 'I signed up' }).click()
    await expect(page.getByRole('link', { name: 'Open their sign-up form' })).toHaveCount(0)
    await openAdmin(page, `/${TEST_COMMUNITY}/admin`)
    await expect(row).toBeVisible()
    await expect(row).not.toContainText('Has a newsletter')
    const { data } = await db.from('look_again').select('found').match(look).single()
    expect(data!.found).toMatchObject({ form: 'https://eepurl.com/made-up', signedUp: expect.any(String) })

    // Two weeks on and nothing came: said again, and Done waits again.
    const long = new Date(Date.now() - 15 * 86_400_000).toISOString()
    expect((await db.from('look_again').update({ found: { ...data!.found, signedUp: long } }).match(look)).error).toBeNull()
    await openAdmin(page, `/${TEST_COMMUNITY}/admin`)
    await expect(row).toContainText('Newsletter hasn’t come')
    await row.click()
    await page.getByRole('tab', { name: 'Newsletter hasn’t come' }).click()
    await expect(page.getByText('and nothing has come.')).toBeVisible()
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByText('and nothing has come.')).toHaveCount(0)
    await openAdmin(page, `/${TEST_COMMUNITY}/admin`)
    await expect(row).toBeVisible()
    await expect(row).not.toContainText('Newsletter hasn’t come')
  } finally {
    await db.from('look_again').delete().match(look)
    await db.from('resource').delete().eq('id', shul!.id)
  }
})
