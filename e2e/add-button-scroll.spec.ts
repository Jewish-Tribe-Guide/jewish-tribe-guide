import { expect, test, type Page } from '@playwright/test'
import { addButton, largestCategory, ready, settled } from './helpers'

// ─────────────────────────────────────────────────────────────────────────────
// Tell us sits in the site header, on a phone (a 44pt blue circle beside
// Set location's pin, board phone-layout-7, Dec 11) as on a computer (D1b,
// Nov 27). It is at the edge, the pin inside it (the user, Dec 11: "let's
// swap tell us and location"), as WhatsApp keeps its filled +. A phone's floated at the bottom right until then, over half a
// tile in the home's right-hand column, so a tap there opened Tell us
// instead of the tile (the user, Nov 24). It floats now only over an open
// listing's sheet, which covers the header (tell-us.spec.ts).
//
// The page is scrolled with the mouse wheel, so the browser fires its own
// scroll events, as a finger's would.
// ─────────────────────────────────────────────────────────────────────────────

const add = addButton

async function open(page: Page, path: string) {
  await page.goto(path)
  await ready(page)
  await settled(page)
  await expect(add(page)).toBeVisible()
}

async function wheel(page: Page, dy: number) {
  // Right of the computer's side column, which scrolls on its own.
  await page.mouse.move(page.viewportSize()!.width - 60, 300)
  await page.mouse.wheel(0, dy)
}

async function checkPhone(page: Page, path: string) {
  await open(page, path)
  await expect(add(page)).toHaveAttribute('data-testid', 'header-add')
  await expect(page.getByTestId('tell-us-button')).toHaveCount(0)
  const box = (await add(page).boundingBox())!
  expect(Math.round(box.width), 'a 44pt circle').toBe(44)
  expect(Math.round(box.height)).toBe(44)
  const header = (await page.getByRole('banner').boundingBox())!
  expect(box.y, 'in the header').toBeLessThan(header.y + header.height)
  const pin = (await page.getByRole('banner').getByRole('button', { name: /location|Live/i }).boundingBox())!
  expect(Math.round(pin.width), 'beside Set location, the same size').toBe(44)
  expect(Math.round(box.x - (pin.x + pin.width)), 'Tell us at the edge, 12 right of the pin').toBe(12)

  // Nothing floats over the page while it scrolls.
  await wheel(page, 300)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100)
  await expect(page.getByTestId('tell-us-button')).toHaveCount(0)
}

test('a phone’s home has Tell us in the header', { tag: '@mobile' }, async ({ page }) => {
  await checkPhone(page, '/philly')
})

test('a phone’s category page has Tell us in the header', { tag: '@mobile' }, async ({ page, request }) => {
  const { category } = await largestCategory(request, 'philly')
  await checkPhone(page, `/philly/${category.id}`)
})

// A computer's home (board D4) and category pages (board P5, Dec 16) have
// no top bar: Tell us and Set location sit across from the search, as
// Slack's and Gmail's views start at their search. A window too short for
// that layout (under 640px tall) keeps the header, and its Tell us.
test('a computer’s category page has no header: Tell us is across from the search', { tag: '@desktop' }, async ({ page, request }) => {
  const { category } = await largestCategory(request, 'philly')
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, `/philly/${category.id}`)
  await expect(page.locator('[data-site-header]')).toBeHidden()
  const top = page.getByTestId('category-top-actions')
  await expect(top.getByTestId('header-add')).toBeVisible()
  await expect(top.getByRole('button', { name: /location|Live/i })).toBeVisible()
  const [search, tell] = await Promise.all([page.getByTestId('category-ask-box').boundingBox(), top.boundingBox()])
  expect(Math.abs(search!.y - tell!.y), 'on the search’s line').toBeLessThanOrEqual(2)
  expect(Math.round(search!.y), 'at the top of the page').toBeLessThan(48)
  // The sr-only h1 still names the page.
  await expect(page.getByRole('heading', { level: 1, name: category.pluralLabel })).toHaveCount(1)

  await page.setViewportSize({ width: 1280, height: 600 })
  await expect(page.locator('[data-site-header]')).toBeVisible()
})

// The header's Tell us (D1) beside the nav and Set location pushed a
// 660px-wide window sideways (744px of page) and wrapped the site's name
// at 1024px. Under 1100px it’s the icon alone.
test('a narrow computer’s header fits without scrolling sideways', { tag: '@desktop' }, async ({ page }) => {
  for (const width of [660, 1024]) {
    await page.setViewportSize({ width, height: 700 })
    await open(page, '/philly')
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}px`).toBeLessThanOrEqual(width)
  }
})
