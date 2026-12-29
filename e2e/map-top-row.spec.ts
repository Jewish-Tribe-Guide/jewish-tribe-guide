import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The desktop Map page's top row (the user, Oct 15): Google Maps' sizes —
// chips 32px tall with 14px words, a 48px search box, 40px round buttons —
// and the chips ending a clear gap before Set location, which sits just
// left of the ✕ on the same line. They were 24px chips with 12px words that
// ran to within 12px of the ✕, Set location on a line of its own under it.
// Sizes and positions, so a real browser: jsdom lays nothing out.

// Oct 16: the phone's chips too, the same size (not the map under the
// status bar, which waits).
test('phone map: the chips are Google Maps’ size too', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const all = page.getByRole('button', { name: 'All', exact: true }).filter({ visible: true })
  await expect(all).toBeVisible()
  expect(Math.round((await all.boundingBox())!.height), 'a chip is 32px tall').toBe(32)
  expect(await all.evaluate((el) => getComputedStyle(el).fontSize), 'its words are 14px').toBe('14px')
})

test('desktop map: Google Maps’ sizes, and the chips and Set location on one line with room', { tag: '@desktop' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)

  const all = page.getByRole('button', { name: 'All', exact: true }).filter({ visible: true })
  await expect(all).toBeVisible()
  const search = page.getByPlaceholder('Search name, address…').locator('xpath=ancestor::form[1]')
  const setLocation = page.getByTestId('map-location-control')
  const chips = page.getByTestId('map-top-chips')

  const box = async (l: typeof all) => (await l.boundingBox())!
  const [a, s, loc, row] = await Promise.all([box(all), box(search), box(setLocation), box(chips)])

  expect(Math.round(a.height), 'a chip is 32px tall').toBe(32)
  expect(await all.evaluate((el) => getComputedStyle(el).fontSize), 'its words are 14px').toBe('14px')
  expect(Math.round(s.height), 'the search box is 48px tall').toBe(48)

  // One line, centred on the search box.
  const middle = (b: { y: number; height: number }) => b.y + b.height / 2
  for (const [name, b] of [['a chip', a], ['Set location', loc]] as const) {
    expect(Math.abs(middle(b) - middle(s)), `${name} is centred on the search box`).toBeLessThanOrEqual(2)
  }
  // Set location in the corner (the ✕ that sat there went Dec 28); the
  // chips end a gap before it.
  // Measured from the Map's own right edge, not the window's: where a
  // scrollbar's room is kept (Linux, Windows), the Map stops 15px short of
  // the window, and CI read 27 from the window's edge where a Mac reads 12.
  const map = await box(page.getByTestId('map-top-row').locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " fixed ")][1]'))
  const fromEdge = map.x + map.width - (loc.x + loc.width)
  expect(fromEdge, `Set location sits in the Map’s corner (the Map ends at ${map.x + map.width}, Set location at ${loc.x + loc.width}, the window is ${page.viewportSize()!.width} wide)`).toBeLessThanOrEqual(16)
  expect(loc.x - (row.x + row.width), 'the chips end a clear gap before Set location').toBeGreaterThanOrEqual(16)
})

// Dec 28 (board C; the user: "a lot of people get confused by map on
// desktop because they can't figure out how to get back"). The Map covered
// the whole window, the site's side column with it, and its only way out
// was a bare ✕ in the far corner. It stops at the side column now, a page
// like any other. Positions and what a click reaches, so a real browser.
test('desktop map: the site’s side column stays, and its Home leaves the Map', { tag: '@desktop' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)

  const side = page.locator('[data-side-column]')
  await expect(side).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close map' })).toHaveCount(0)

  // The Map begins where the column ends: nothing of it lies over the
  // column, and nothing of the column under the Map's search box.
  const search = page.getByPlaceholder('Search name, address…').locator('xpath=ancestor::form[1]')
  const [col, box] = [(await side.boundingBox())!, (await search.boundingBox())!]
  expect(box.x, 'the search box starts right of the side column').toBeGreaterThanOrEqual(col.x + col.width)
  const home = side.getByRole('link', { name: 'Home', exact: true })
  const at = (await home.boundingBox())!
  const onTop = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-side-column]'), [at.x + at.width / 2, at.y + at.height / 2])
  expect(onTop, 'Home is what a click there reaches, not the Map').toBe(true)
  await expect(side.getByRole('link', { name: 'Map', exact: true })).toHaveAttribute('aria-current', 'page')

  await home.click()
  await expect(page).toHaveURL(new RegExp(`/${community}/?$`))
})
