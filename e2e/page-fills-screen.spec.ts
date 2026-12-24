import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// A page's <main> is flex-1 under the body's flex column, so a short page
// still fills the screen, and the phone's map (a full screen that must not
// scroll) has the whole window from its first paint. Board D4's wrappers
// round the side column (Dec 16) broke that chain as plain blocks: the map
// drew short, then jumped (layout-shift.spec, 1 run in 10). Only a real
// browser lays it out.

test('the map page’s <main> reaches the bottom of the window', async ({ page }) => {
  await page.goto(`/${await defaultCommunity(page)}/map`)
  await ready(page)
  const main = page.locator('main').first()
  await expect
    .poll(async () => {
      const b = (await main.boundingBox())!
      return Math.round(b.y + b.height)
    })
    .toBeGreaterThanOrEqual(page.viewportSize()!.height - 1)
})
