import { test, expect } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// A page with no map has the home's right column on a wide computer screen
// (Dec 24): You, Zmanim, About and Privacy sat alone in a narrow column
// with a bar across the top (the user: "About and privacy seem really
// crunched"). Positional and by width, so jsdom can't see it.

test.describe('the right column on pages without a map', { tag: '@desktop' }, () => {
  test('a wide screen: the rail beside the page, no bar across the top, nothing sideways', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const community = await defaultCommunity(page)
    for (const path of ['about', 'privacy', 'you', 'zmanim']) {
      await page.goto(`/${community}/${path}`)
      await ready(page)
      const rail = page.getByTestId('home-rail')
      await expect(rail, path).toBeVisible()
      await expect(page.locator('[data-site-header]'), path).toBeHidden()
      // Beside the page's own column, not under it.
      const column = (await page.getByRole('heading', { level: 1 }).first().boundingBox())!
      const beside = (await rail.boundingBox())!
      expect(beside.x, path).toBeGreaterThan(column.x + column.width)
      // Nothing to scroll sideways. Not `toBe(0)`: where scrollbars take
      // room (CI's browser), the difference came out as -15.
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0)
    }
  })

  // The user, of the menu over Right now and Coming up: "feels like a weird
  // mix of this page and all pages". And of Zmanim: "looks funny that we
  // have zmanim on the right when we're already there".
  test('About and Privacy have their own menu and nothing of the site’s; Zmanim has Right now and no Coming up', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const community = await defaultCommunity(page)
    for (const path of ['about', 'privacy']) {
      await page.goto(`/${community}/${path}`)
      await ready(page)
      const rail = page.getByTestId('home-rail')
      await expect(rail.getByRole('navigation', { name: 'On this page' }), path).toBeVisible()
      await expect(rail.getByTestId('rail-right-now'), path).toHaveCount(0)
      await expect(rail.getByTestId('rail-coming-up'), path).toHaveCount(0)
    }
    await page.goto(`/${community}/zmanim`)
    await ready(page)
    const rail = page.getByTestId('home-rail')
    await expect(rail.getByTestId('rail-right-now')).toBeVisible()
    await expect(rail.getByTestId('rail-coming-up')).toHaveCount(0)
    await page.goto(`/${community}/you`)
    await ready(page)
    await expect(page.getByTestId('home-rail').getByTestId('rail-right-now')).toBeVisible()
  })

  test('a narrower window keeps the bar across the top and has no rail', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 800 })
    const community = await defaultCommunity(page)
    await page.goto(`/${community}/about`)
    await ready(page)
    await expect(page.locator('[data-site-header]')).toBeVisible()
    await expect(page.getByTestId('home-rail')).toHaveCount(0)
  })
})
