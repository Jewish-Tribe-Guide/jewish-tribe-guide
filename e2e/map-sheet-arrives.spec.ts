import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The Map's sheet is at its rest from the first frame it can be seen. Its
// first frame is at the top of its box, before the library has said how
// far down its rest is, and with its glide on it was seen sliding down to
// its handle each time the Map opened (the owner, Dec 29: "when I go to
// map I see the bottom sheet going down"). Read frame by frame in the
// page: where its top is in every frame it can be seen.
test('the Map’s sheet is never seen above where it rests as the Map opens', { tag: '@mobile' }, async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { tops: number[] }
    w.tops = []
    const look = () => {
      const sheet = document.querySelector('[data-testid="map-sheet"]')
      if (sheet && getComputedStyle(sheet).visibility !== 'hidden') w.tops.push(Math.round(sheet.getBoundingClientRect().top))
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  await expect(sheet).toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as unknown as { tops: number[] }).tops.length)).toBeGreaterThan(20)
  const tops = await page.evaluate(() => (window as unknown as { tops: number[] }).tops.slice())
  const rest = tops[tops.length - 1]
  expect(Math.min(...tops), `seen as high as this, resting at ${rest}`).toBeGreaterThanOrEqual(rest - 2)
  // And it still glides when it's moved.
  await expect(sheet).toHaveCSS('transition-property', /transform/)
})
