import { expect, test, type Page } from '@playwright/test'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'

// ─────────────────────────────────────────────────────────────────────
// A watch turned off and on for real. The switch is the site owner's, on
// the owner's console, since Dec 24 (the user: "that feels like something
// an admin shouldn't control"); until then it was on each job's page in
// the community's own admin (Oct 31, boards L2b and L1). Here: the owner
// turns Broken links off for the community, the community's admin sees it
// Off on Watches and on its page with no switch to turn it back, and the
// community's own route refuses to. Broken links, as every community has
// it and turning it off here runs nothing: this suite starts no nightly
// run. Put back on in `finally`, whatever happens.
// ─────────────────────────────────────────────────────────────────────

const accessOf = async (page: Page) => {
  const token = await page.evaluate(() => Object.entries(localStorage).find(([k]) => k.includes('auth-token'))?.[1] ?? '')
  return token ? (JSON.parse(token) as { access_token?: string }).access_token : undefined
}

test('the site owner turns a watch off for a community; its admin sees Off and can’t turn it on', async ({ page, request }) => {
  await page.goto('/admin')
  const fold = page.locator(`[data-watching="${TEST_COMMUNITY}"]`)
  await fold.getByRole('button', { name: 'Watches' }).click()
  const links = fold.getByRole('switch', { name: /^Broken links on for / })
  try {
    await expect(links).toHaveAttribute('aria-checked', 'true')
    await expect(fold).toContainText('All on')
    await links.click()
    await expect(links).toHaveAttribute('aria-checked', 'false')
    await expect(fold).toContainText('1 off')

    // The community's admin: Off on the list and on its page, and no switch.
    await page.goto(`/${TEST_COMMUNITY}/admin/watches`)
    const row = page.getByRole('main').getByRole('link', { name: /^Broken links/ })
    await expect(row).toContainText('Off')
    await row.click()
    await expect(page.getByTestId('watching-state')).toHaveText('Off')
    await expect(page.getByTestId('watching')).toBeVisible()
    await expect(page.getByRole('switch')).toHaveCount(0)

    // And its own route refuses, whoever asks.
    const access = await accessOf(page)
    const refused = await request.post(`/api/admin/watches?community=${TEST_COMMUNITY}`, { headers: { Authorization: `Bearer ${access}` }, data: { action: 'job-on', kind: 'links' } })
    expect(refused.status()).toBe(403)

    // Back on, from the console; a reload there still says so.
    await page.goto('/admin')
    await fold.getByRole('button', { name: 'Watches' }).click()
    await expect(links).toHaveAttribute('aria-checked', 'false')
    await links.click()
    await expect(links).toHaveAttribute('aria-checked', 'true')
    await page.goto(`/${TEST_COMMUNITY}/admin/watches`)
    await expect(page.getByRole('main').getByRole('link', { name: /^Broken links/ })).not.toContainText('Off')
  } finally {
    const access = await accessOf(page)
    if (access) await request.post(`/api/admin/communities/${TEST_COMMUNITY}/watching`, { headers: { Authorization: `Bearer ${access}` }, data: { id: 'links', on: true } })
  }
})
