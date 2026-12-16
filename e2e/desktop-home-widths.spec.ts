import { expect, test, type Locator } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The computer home sizes itself by its own box, not by the window (the
// user, Nov 12: "our desktop homepage is [not] so great at shrinking").
// Since board D4 (Dec 16) the side column takes 16rem of every computer
// window, so at a narrow one the search and its two pills (Set location,
// Tell us) share what's left. Only a real browser lays that out.

const box = async (l: Locator) => {
  const b = await l.boundingBox()
  if (!b) throw new Error('not laid out')
  return b
}

for (const width of [820, 1280]) {
  test(`at ${width}px the search and its pills sit in one row, inside the window`, { tag: '@desktop' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`/${await defaultCommunity(page)}`)
    await ready(page)

    const hero = page.getByTestId('desktop-hero')
    const search = await box(hero.getByRole('textbox', { name: 'Search resources' }))
    const tellUs = await box(page.getByTestId('home-tell-us'))
    const column = await box(page.locator('[data-side-column]'))

    expect(search.x, 'the search starts right of the side column').toBeGreaterThanOrEqual(column.x + column.width)
    // A usable box, not a sliver.
    expect(search.width, 'the search keeps room to type').toBeGreaterThan(220)
    expect(tellUs.x, 'Tell us beside the search').toBeGreaterThan(search.x + search.width)
    expect(Math.abs(tellUs.y + tellUs.height / 2 - (search.y + search.height / 2)), 'on the search box’s line').toBeLessThan(8)
    expect(tellUs.x + tellUs.width, 'Tell us inside the window').toBeLessThanOrEqual(width)
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(sideways, 'nothing scrolls sideways').toBeLessThanOrEqual(0)
  })
}
