import { expect, test } from '@playwright/test'
import { categoryWithHoursField, categoryWithListings, defaultCommunity, ready } from './helpers'

// Filters is an entry in the browser's history (Dec 6). It was state alone:
// a tester opened Filters, pressed Back, which left the page, then Forward,
// which brought the page back with Filters still up. Now Back closes the
// sheet and stays on the page; Forward opens it again. In a real browser
// because Next's router, its kept pages and popstate's order are all real
// here and none of them are in jsdom (AGENTS.md).

for (const where of ['category page', 'Map'] as const) {
  test(`Back closes Filters on the ${where} and stays there; Forward opens it again`, async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithHoursField(request, community)
    const path = where === 'Map' ? `/${community}/map` : `/${community}/${category.id}`
    const query = where === 'Map' ? `?cat=${category.id}` : ''
    // A night hour, when nothing is open. With exactly one place open the
    // Map opens it on its own (a lone match, as Google Maps does), closing
    // Filters, and the seed's one childcare place is open on weekdays: this
    // passed every night and failed by day (Dec 28).
    await page.clock.setFixedTime(new Date('2026-10-13T03:00:00-04:00'))

    await page.goto(`/${community}`)
    await ready(page)
    await page.goto(path + query)
    await ready(page)

    const button = where === 'Map' ? page.getByTestId('map-filters-button') : page.getByRole('button', { name: /^Filters/ })
    const dialog = page.getByRole('dialog', { name: 'Filters' })
    await button.filter({ visible: true }).first().click()
    await expect(dialog).toBeVisible()
    await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBe('filters')

    await page.goBack()
    await expect(dialog).toHaveCount(0)
    expect(new URL(page.url()).pathname).toBe(path)

    await page.goForward()
    await expect(dialog).toBeVisible()

    // Closed on the page, a filter chosen in it stays in the link, and the
    // sheet is gone from it.
    await dialog.getByRole('switch', { name: 'Open now' }).first().click()
    await expect.poll(() => new URL(page.url()).search).toMatch(/open/i)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
    expect(new URL(page.url()).pathname).toBe(path)
    await expect(page).toHaveURL(/open/i)
  })
}

// Show N is in the sheet's foot, under what scrolls, on a category page and
// on the Map alike. It was a sticky line inside the scrolling part on a
// category page (and on an iPhone the chips showed under it, Dec 13), and
// on the Map it ended the list, so it needed scrolling to reach (the
// owner, Dec 29: "I would have thought that would be one filter").
for (const where of ['category page', 'Map'] as const) {
  test(`Show is in Filters’ foot on the ${where}, in view without scrolling, and Filters is as tall as what it holds`, { tag: '@mobile' }, async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithHoursField(request, community)
    await page.clock.setFixedTime(new Date('2026-10-13T03:00:00-04:00'))
    await page.goto(where === 'Map' ? `/${community}/map` : `/${community}/${category.id}`)
    await ready(page)
    const button = where === 'Map' ? page.getByTestId('map-filters-button') : page.getByRole('button', { name: /^Filters/ })
    await button.filter({ visible: true }).first().click()
    const sheet = page.getByRole('dialog', { name: 'Filters' })
    await expect(sheet).toBeVisible()
    await expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'it has come up').toBe(0)

    const show = sheet.getByRole('button', { name: /^Show \d+ / })
    await expect(show).toBeVisible()
    const viewport = page.viewportSize()!
    const at = await show.evaluate((el) => {
      const foot = el.closest('[data-sheet-foot]')
      return { bottom: el.getBoundingClientRect().bottom, footBottom: foot?.getBoundingClientRect().bottom ?? -1, inScroller: !!el.closest('[data-base-ui-drawer-content], .overflow-y-auto') }
    })
    expect(at.inScroller, 'Show is outside what scrolls').toBe(false)
    expect(at.bottom, 'Show is on the screen').toBeLessThanOrEqual(viewport.height)
    // One height, as tall as what it holds (Dec 29): no handle to pull it
    // up by, and nothing cut off that a pull would show.
    await expect(sheet.getByRole('button', { name: 'Drag to resize' })).toHaveCount(0)
    await expect(sheet).toHaveAttribute('data-sheet', 'content')
    expect(Math.abs(at.footBottom - viewport.height), 'the foot sits on the bottom of the screen').toBeLessThanOrEqual(1)
  })
}

// On a computer, a listing opened at its own address (/philly/synagogue/
// mekor-…) has no ?item. Back from a sheet over it (its Edit, a day of its
// minyanim) closed the listing and wrote the category's address over its
// own, because the category page read "no ?item" as "no listing" (Dec 16).
test('Back from a sheet over a listing at its own address keeps the listing', { tag: '@desktop' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`)).json()
  const first = (body.resources as { id: string; name: string }[])[0]
  await page.goto(`/${community}/${category.id}/${first.id}`)
  await ready(page)
  const listingPath = new URL(page.url()).pathname
  const heading = page.getByRole('heading', { name: first.name }).filter({ visible: true }).first()
  await expect(heading).toBeVisible()

  // Tell us is on every listing; a box's Edit and a day's › are sheets
  // in the address the same way.
  await page.getByRole('button', { name: 'Tell us' }).filter({ visible: true }).first().click()
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toMatch(/^tell-us/)

  await page.goBack()
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
  await expect(heading).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(listingPath)
})
