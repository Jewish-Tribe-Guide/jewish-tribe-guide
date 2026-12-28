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

// Show N listings is pinned to the sheet's foot, and its white reaches the
// bottom of the sheet. On an iPhone the sheet keeps the home bar's space
// clear below its last line, and the foot only reached 20px into it, so
// the chips scrolled into view under the button (the user, Dec 13). Chromium
// has no home bar, so the test gives the sheet that space (--sheet-pb, as
// env(safe-area-inset-bottom) does on an iPhone) and scrolls partway.
test('the Show foot covers the sheet to its bottom edge', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithHoursField(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await page.getByRole('button', { name: /^Filters/ }).filter({ visible: true }).first().click()
  const foot = page.getByTestId('show-foot')
  await expect(foot).toBeVisible()
  const [footBottom, sheetBottom] = await foot.evaluate((el) => {
    const scroller = el.closest('.overflow-y-auto') as HTMLElement
    scroller.style.setProperty('--sheet-pb', 'calc(1rem + 34px)')
    scroller.style.paddingBottom = 'calc(1rem + 34px)'
    scroller.scrollTop = 120
    return [el.getBoundingClientRect().bottom, scroller.getBoundingClientRect().bottom]
  })
  expect(footBottom).toBeGreaterThanOrEqual(sheetBottom - 1)
})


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
