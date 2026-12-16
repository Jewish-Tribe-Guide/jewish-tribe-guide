import { expect, test, type Locator } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The computer home sizes itself by its own box, not by the window (the
// user, Nov 12: "our desktop homepage is [not] so great at shrinking").
// Since board D4 (Dec 16) the side column takes 16rem of every computer
// window, so at a narrow one the search and its two pills (Set location,
// Tell us) share what's left; from 1280px they move to the rail (board
// T6). Only a real browser lays that out.

const box = async (l: Locator) => {
  const b = await l.boundingBox()
  if (!b) throw new Error('not laid out')
  return b
}

for (const width of [820, 1180]) {
  test(`at ${width}px the search and its pills sit in one row, inside the window`, { tag: '@desktop' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`/${await defaultCommunity(page)}`)
    await ready(page)

    const hero = page.getByTestId('desktop-hero')
    const search = await box(hero.getByRole('textbox', { name: 'Search resources' }))
    // The hero's own: the rail has a copy too, hidden this narrow.
    const tellUs = await box(hero.getByTestId('home-tell-us'))
    const column = await box(page.locator('[data-side-column]'))

    expect(search.x, 'the search starts right of the side column').toBeGreaterThanOrEqual(column.x + column.width)
    // A usable box, not a sliver.
    expect(search.width, 'the search keeps room to type').toBeGreaterThan(220)
    expect(tellUs.x, 'Tell us beside the search').toBeGreaterThan(search.x + search.width)
    expect(Math.abs(tellUs.y + tellUs.height / 2 - (search.y + search.height / 2)), 'on the search box’s line').toBeLessThan(8)
    expect(tellUs.x + tellUs.width, 'Tell us inside the window').toBeLessThanOrEqual(width)
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(sideways, 'nothing scrolls sideways').toBeLessThanOrEqual(0)
    // No rail this narrow: Right now stays in the middle, under the search.
    await expect(page.getByTestId('home-rail')).toBeHidden()
    expect((await box(page.getByTestId('right-now').locator('visible=true'))).y).toBeGreaterThan(search.y)
  })
}

// Board T6: from 1280px the home is the side column, a middle of at most
// 640px and the rail with Set location, Tell us and Right now (the user,
// Dec 16: "I want right now on the side"), all inside the window.
for (const width of [1280, 1600]) {
  test(`at ${width}px the rail sits right of the middle, with the pills`, { tag: '@desktop' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`/${await defaultCommunity(page)}`)
    await ready(page)
    const hero = page.getByTestId('desktop-hero')
    const search = await box(hero.getByRole('textbox', { name: 'Search resources' }))
    const heroBox = await box(hero)
    const rail = page.getByTestId('home-rail')
    const railBox = await box(rail)
    const tellUs = await box(rail.getByTestId('home-tell-us'))
    // The pills have gone to the rail, so the search's line is the
    // middle's whole width: only the box's own glass and padding are
    // either side of where you type.
    await expect(hero.getByTestId('home-tell-us')).toBeHidden()
    expect(search.x + search.width, 'the search fills the middle').toBeGreaterThan(heroBox.x + heroBox.width - 60)
    expect(search.width, 'a wide box').toBeGreaterThan(480)
    await expect(rail.getByTestId('right-now'), 'Right now in the rail').toBeVisible()
    expect(await page.getByTestId('right-now').locator('visible=true').count(), 'and only there').toBe(1)
    expect(railBox.x, 'the rail right of the search').toBeGreaterThan(search.x + search.width)
    expect(tellUs.x + tellUs.width, 'Tell us inside the window').toBeLessThanOrEqual(width)
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(sideways, 'nothing scrolls sideways').toBeLessThanOrEqual(0)
  })
}
