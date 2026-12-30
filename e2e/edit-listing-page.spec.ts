import { expect, test } from '@playwright/test'
import { categoryWithListings, defaultCommunity, ready } from './helpers'

// Edit listing on a phone's listing page (the owner, Dec 29, after tapping
// a place on Grocery and then Edit listing): "I still see grocery and that
// back button and there's a separate back button for edit the listing",
// and its Send "only showing on scroll", at the end of the page under the
// Home / Map / You bar. The page is one task while editing: the header is
// "Edit listing" and one Back, to the listing; Send is pinned to the
// bottom of the screen, and the bar steps aside until the editor is left.
// The header keeps Set location and Tell us, as on every page (the owner,
// Dec 29: "just to keep them on every page and not take them off").
test('Edit listing on a listing’s page: one header with one Back, and Send pinned where the bar was', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await page.getByRole('button', { name: /^Show details for / }).filter({ visible: true }).first().click()
  const listing = page.getByTestId('listing-page')
  await expect(listing).toBeVisible()
  const header = page.locator('header').filter({ visible: true }).first()
  const bar = page.getByRole('navigation', { name: 'Primary' })
  await expect(bar).toBeVisible()
  await expect(page.getByTestId('header-add').filter({ visible: true })).toHaveCount(1)

  const edit = listing.getByRole('button', { name: 'Edit listing' }).filter({ visible: true }).first()
  await edit.scrollIntoViewIfNeeded()
  await edit.click()
  await expect.poll(() => new URL(page.url()).searchParams.get('editing')).not.toBeNull()

  // One header: the editor's name, in the page's own header.
  await expect(header).toContainText('Edit listing')
  await expect(header).not.toContainText(category.pluralLabel || category.label)
  // One Back: the header's. None in the page under it.
  await expect(listing.getByRole('button', { name: /^Back/ }).filter({ visible: true })).toHaveCount(0)
  // Its heading is still there for a screen reader, and out of sight.
  expect((await listing.getByRole('heading', { name: 'Edit listing' }).boundingBox())!.width, 'no second title on the page').toBeLessThanOrEqual(1)
  // The header keeps its two buttons, as on every page; the bar has
  // stepped aside for Send.
  await expect(page.getByTestId('header-add').filter({ visible: true })).toHaveCount(1)
  await expect(header.getByRole('button', { name: /location/i }).filter({ visible: true })).toHaveCount(1)
  await expect(bar).toHaveCount(0)

  // Send is pinned to the bottom of the screen, with nothing over it.
  const send = page.getByTestId('page-foot').getByRole('button').first()
  await expect(send).toBeVisible()
  const at = await send.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return { bottom: r.bottom, screen: window.innerHeight, onTop: top === el || el.contains(top), scrollY: window.scrollY }
  })
  expect(at.scrollY, 'without scrolling').toBe(0)
  expect(at.bottom, 'on the screen').toBeLessThanOrEqual(at.screen)
  expect(at.bottom, 'at its foot').toBeGreaterThan(at.screen - 120)
  expect(at.onTop, 'nothing over it').toBe(true)

  // The header's Back returns to the listing, where the header, its
  // buttons and the bar are as they were.
  await header.getByRole('button').first().click()
  await expect.poll(() => new URL(page.url()).searchParams.get('editing')).toBeNull()
  await expect(listing).toBeVisible()
  await expect(header).toContainText(category.pluralLabel || category.label)
  await expect(page.getByTestId('header-add').filter({ visible: true })).toHaveCount(1)
  await expect(bar).toBeVisible()
  await expect(page.getByTestId('page-foot')).toHaveCount(0)
})
