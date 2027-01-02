import { expect, test } from '@playwright/test'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'

// On a phone the admin's heading stays at the top as the site's header
// does (the user, Dec 11: "the header should hold like the main site
// header"): white, with no line, while the page scrolls under it. Both
// kinds: an area's own heading (Places) and a screen's with its way back
// (Category pages). Positions, so a real browser's job. Writes nothing.

test.use({ viewport: { width: 390, height: 600 } })

for (const [path, title] of [
  ['places', 'Places'],
  ['category-pages', 'Category pages'],
] as const) {
  test(`${title}: the heading holds at the top while the page scrolls`, async ({ page }) => {
    await page.goto(`/${TEST_COMMUNITY}/admin/${path}`)
    const heading = page.getByRole('heading', { level: 1, name: title })
    await expect(heading).toBeVisible()
    const head = heading.locator('xpath=ancestor::header[1]')
    // Enough below it to scroll.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeGreaterThan(300)
    await page.mouse.wheel(0, 300)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
    const box = (await head.boundingBox())!
    expect(Math.round(box.y)).toBe(0)
    await expect(heading).toBeInViewport()
    // The page's own white, and nothing showing through it.
    expect(await head.evaluate((h) => getComputedStyle(h).backgroundColor)).toBe('rgb(255, 255, 255)')
    expect(await head.evaluate((h) => getComputedStyle(h).borderBottomWidth)).toBe('0px')
  })
}

test('Places’ chips sit 8px apart, as the site’s do', async ({ page }) => {
  await page.goto(`/${TEST_COMMUNITY}/admin/places`)
  const all = page.getByRole('button', { name: /^On the site:/ })
  const category = page.getByRole('button', { name: /^Category:/ })
  await expect(category).toBeVisible()
  const a = (await all.boundingBox())!
  const b = (await category.boundingBox())!
  expect(Math.round(b.x - (a.x + a.width))).toBe(8)
})
