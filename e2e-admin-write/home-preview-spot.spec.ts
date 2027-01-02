import { expect, test } from '@playwright/test'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'

// The Home page settings light up, in the preview beside them, the part of
// the real page each box changes. Only a real browser lays the page out.
// Writes nothing.

test('hovering a box lights its part of the preview, and Phone shows the phone’s', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 700 })
  await page.goto(`/${TEST_COMMUNITY}/admin/home`)
  const frame = page.frameLocator('iframe[title="Preview"]')
  const lit = frame.locator('[data-spot-lit]')
  // A hover before the preview has drawn lights nothing, and the mouse
  // doesn't move again to retry (failed once that way, Dec 11).
  await expect(frame.locator('[data-spot~="card-rightNow"]').first()).toBeAttached()

  await page.getByRole('region', { name: 'Top of the page' }).hover()
  await expect(lit).toHaveAttribute('data-spot', 'top')

  // The preview scrolls to the part; the settings stay under the mouse.
  const cards = page.getByRole('region', { name: 'Cards under the search' })
  await cards.scrollIntoViewIfNeeded()
  const settingsAt = await page.evaluate(() => window.scrollY)
  await cards.hover()
  await expect(lit.first()).toHaveAttribute('data-spot', /\bcards\b/)
  expect(await page.evaluate(() => window.scrollY)).toBe(settingsAt)

  // Phone shows the phone's boxes, and the preview as a phone.
  await page.getByRole('group', { name: 'Show the page on' }).getByRole('button', { name: 'Phone' }).click()
  await expect(page.getByRole('region', { name: 'Cards under the search' })).toHaveCount(0)
  await expect.poll(async () => (await page.locator('iframe[title="Preview"]').boundingBox())?.width).toBeLessThan(500)
  await page.getByRole('region', { name: 'Search box' }).hover()
  await expect(lit.first()).toHaveAttribute('data-spot', /\btop\b/)
})

test('the computer preview shows the whole page, and opens full size on a click', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto(`/${TEST_COMMUNITY}/admin/home`)
  const shown = page.getByRole('button', { name: 'Open the preview' })
  const frame = page.frameLocator('iframe[title="Preview"]')
  await expect(frame.locator('body')).toBeVisible()
  // Drawn, not only opened: the empty frame is 292px too, and holds still
  // while the page loads, which read as settled (1 run in 4, Jan 2).
  await expect(frame.locator('[data-spot~="card-rightNow"]').first()).toBeAttached()

  // The frame is as tall as the page in it, so nothing is cut off: its own
  // window has nothing left to scroll. One screen of 1,100 is 292px here.
  // The computer home is one screen since board D (Dec 16), so at least that.
  await expect.poll(async () => (await shown.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(290)
  const inside = page.locator('iframe[title="Preview"]')
  await expect
    .poll(() => inside.evaluate((f: HTMLIFrameElement) => f.contentDocument!.documentElement.scrollHeight - f.contentWindow!.innerHeight))
    .toBeLessThanOrEqual(1)
  // And it settles once the page has drawn, rather than growing with
  // itself: a whole page, not one stretched by its own frame.
  let last = 0
  await expect
    .poll(async () => {
      const now = (await shown.boundingBox())!.height
      const still = now === last
      last = now
      return still
    }, { timeout: 20_000, intervals: [1000] })
    .toBe(true)
  await page.waitForTimeout(3000)
  expect((await shown.boundingBox())!.height).toBe(last)
  // A ceiling on top: the whole computer home is about 820px here since
  // board G5c's roomier sections (Nov 11); a frame stretched by itself would
  // run far past this.
  expect(last).toBeLessThan(1000)

  const full = page.locator('iframe[title="Site preview"]')
  const editor = new RegExp(`/${TEST_COMMUNITY}/admin/home$`)
  await shown.click()
  await expect(full).toBeVisible()
  await expect(page).toHaveURL(/[?&]preview=open\b/)
  await page.getByRole('button', { name: '← Back to editor' }).click()
  await expect(shown).toBeVisible()
  // The editor shows at once; its step back in history lands a moment
  // later (useScreenHistory queues it). A Forward before then did nothing,
  // and the step back then left the editor showing: CI on three PRs, Nov
  // 20. Wait for the address, as a person's next click would.
  await expect(page).toHaveURL(editor)

  // Browser Back and Forward close and open it, and Back goes no further
  // than the settings (the user, Nov 4).
  await page.goForward()
  await expect(full).toBeVisible()
  await page.goBack()
  await expect(shown).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/${TEST_COMMUNITY}/admin/home$`))
  await page.goForward()
  await expect(full).toBeVisible()
})
