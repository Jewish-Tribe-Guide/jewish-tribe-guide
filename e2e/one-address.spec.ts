import { expect, test } from '@playwright/test'
import { categoryWithListings, defaultCommunity, largestCategory, ready } from './helpers'

// A place has one address, its own: /philly/grocery/trader-joe-s-cc1812
// (the owner, Dec 29: "why do we have different urls I'm confused"). Until
// Dec 30 a place tapped in a category's list was `?item=<long id>` on the
// category's address, written by hand with no navigation, while the same
// place from search or its own link was the readable one.
//
// A tapped row is a real change of address now, through Next's router, and
// the category's screen is drawn by a layout the two addresses share, so
// the list is still there on Back. What that must not cost: the list (and
// a computer's map beside it) being built again, or the tap waiting on the
// server. A phone's Back to the row it left is listing-detail.spec.ts's.

const rowLinks = /^Show details for /

test('a computer: a tapped row is the place’s own address, beside the same map, and Back is the list', { tag: '@desktop' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await largestCategory(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  const rows = page.getByTestId('directory-row').filter({ visible: true })
  const row = rows.nth(4)
  await expect(row).toBeVisible()
  const link = row.getByRole('link', { name: rowLinks })
  const name = (await link.getAttribute('aria-label'))!.replace(rowLinks, '')
  const href = await link.getAttribute('href')
  expect(href, 'the row is a link to the place’s own, readable address').toMatch(new RegExp(`^/${community}/${category.id}/[a-z0-9-]+$`))
  expect(href).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/)

  // The screen is the same one before and after: marked here, found there.
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('main, [data-testid="list-under-place"], [data-testid="category-map"]')) (el as HTMLElement).dataset.sameScreen = '1'
  })
  const marked = () => page.evaluate(() => document.querySelectorAll('[data-same-screen]').length)
  const before = await marked()
  expect(before).toBeGreaterThanOrEqual(2)

  await row.click()
  const column = page.getByTestId('listing-column')
  await expect(column).toBeVisible()
  await expect(column.getByRole('heading', { name, exact: true }).first()).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`${href}$`))
  expect(new URL(page.url()).search).toBe('')
  expect(await marked(), 'the list, and the map beside it, were not built again').toBe(before)
  await expect(page.getByTestId('list-under-place')).toBeHidden()

  // A reload of the address is the place.
  await page.reload()
  await ready(page)
  await expect(column.getByRole('heading', { name, exact: true }).first()).toBeVisible()

  // Back (twice the same entry: the reload) is the list, at its address.
  await page.goBack()
  await expect(column).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).pathname).toBe(`/${community}/${category.id}`)
  await expect(page.getByRole('link', { name: `Show details for ${name}`, exact: true }).first()).toBeVisible()
})

// The list's own way back ("‹ All 71 places") is the browser's Back when
// the list is the entry behind, so Forward opens the place again and no
// second copy of the list is left in the history.
test('a computer: the place’s own way back to the list takes the entry back', { tag: '@desktop' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await page.getByRole('link', { name: rowLinks }).filter({ visible: true }).first().click()
  const column = page.getByTestId('listing-column')
  await expect(column).toBeVisible()
  const place = page.url()
  await column.getByRole('button', { name: /^All \d+ places?$/ }).click()
  await expect(column).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).pathname).toBe(`/${community}/${category.id}`)
  await page.goForward()
  await expect(column).toBeVisible()
  expect(page.url()).toBe(place)
})

// The tap is drawn without the server. The category's screen already has
// every place; the place's page under it only adds its title and its
// structured data, behind a boundary, so nothing waits for them. Every
// answer from the server is held back here once the list has settled, and
// the place opens all the same. (Measured Dec 30, with the server held
// back half a second: 0.6s to the place while the page read its address
// before anything, 0.16s since.) Order, never time.
for (const size of ['@mobile', '@desktop'] as const) {
  test(`a tapped row opens its place without waiting on the server ${size}`, { tag: size }, async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await largestCategory(request, community)
    // What every row shares, fetched ahead once as the first rows come on
    // screen: the shell of a place's page.
    const shell = page.waitForResponse((r) => {
      const h = r.request().headers()
      return !!h['next-router-prefetch'] && (h['next-router-segment-prefetch'] ?? '').includes('__PAGE__') && new URL(r.url()).pathname.startsWith(`/${community}/${category.id}/`)
    })
    await page.goto(`/${community}/${category.id}`)
    await ready(page)
    await shell
    // A row well down the list, not one of the first few (whose own
    // addresses the browser has looked up ahead): it has nothing of its
    // own in hand.
    const link = page.getByRole('link', { name: rowLinks }).filter({ visible: true }).nth(12)
    const href = (await link.getAttribute('href'))!
    await link.scrollIntoViewIfNeeded()
    await page.waitForTimeout(500)

    let release = () => {}
    const held = new Promise<void>((r) => (release = r))
    const asked: string[] = []
    await page.route('**/*', async (route) => {
      const h = route.request().headers()
      if (h['rsc'] || h['next-router-prefetch']) {
        asked.push(new URL(route.request().url()).pathname)
        await held
      }
      await route.continue().catch(() => {})
    })

    const name = (await link.getAttribute('aria-label'))!.replace(rowLinks, '')
    await link.click()
    const place = page.getByTestId(size === '@mobile' ? 'listing-page' : 'listing-column')
    await expect(place.getByRole('heading', { name, exact: true }).first()).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`${href}$`))
    expect(asked.length, 'the server was asked, and not waited for').toBeGreaterThan(0)
    release()
  })
}
