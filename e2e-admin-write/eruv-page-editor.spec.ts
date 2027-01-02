import { expect, test, type Locator, type Page } from '@playwright/test'
import { openAdmin } from '../e2e/helpers'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'

// ─────────────────────────────────────────────────────────────────────────────
// The Eruv page is edited as every page is (tracker 110, Nov 30). Until
// then its editor kept rules from when eruvs had a table of their own: no
// Photo, no Before it's opened or Questions, a field picker cut to seven
// kinds, and its Status and Map offered to no other page. The user: "I
// don't see a place to add a photo for eruv?" and "I don't see ability to
// add a field for status and for map".
//
// Reads only: it opens the editor and its picker and saves nothing.
// ─────────────────────────────────────────────────────────────────────────────

const visible = (page: Page, l: Locator) => l.and(page.locator(':visible'))

test('the Eruv page’s editor has a Photo, every page’s boxes and every kind of field', async ({ page }) => {
  await openAdmin(page, `/${TEST_COMMUNITY}/admin/category-pages/cat:eruv-information`)
  await expect(visible(page, page.getByRole('heading', { name: /Eruv/, level: 1 }))).toBeVisible()
  await expect(visible(page, page.getByRole('heading', { name: /Questions/ }))).toBeVisible()
  // The photo is the card's first line, as on every page.
  await expect(visible(page, page.getByRole('heading', { name: /Before it’s opened/ }))).toBeVisible()
  await visible(page, page.getByRole('button', { name: /^First line/ })).click()
  await expect(visible(page, page.getByText('Photo', { exact: true }))).toBeVisible()

  // A kind its old picker left out: davening times, from Synagogues.
  await visible(page, page.getByRole('button', { name: 'Add a field to Contact' })).click()
  await visible(page, page.getByRole('searchbox', { name: 'Search fields' })).fill('Davening')
  await expect(visible(page, page.getByRole('button', { name: /^Davening Times/ })).first()).toBeVisible()
  // (Its own Status isn't offered again: a page's picker leaves out what
  // the page has. A page without one is, below.)
  await visible(page, page.getByRole('button', { name: 'Make your own field' })).click()
  await expect(visible(page, page.getByRole('button', { name: /^A list of items/ }))).toBeVisible()
})

// Board F8 (Nov 30): a page of places is offered Status and Map in its
// boxes too, with no warning, as any field.
test('a page of places is offered Status and Map in any box', async ({ page }) => {
  await openAdmin(page, `/${TEST_COMMUNITY}/admin/category-pages/cat:synagogue`)
  await visible(page, page.getByRole('button', { name: 'Add a field to Contact' })).click()
  const search = visible(page, page.getByRole('searchbox', { name: 'Search fields' }))
  await search.fill('Status')
  await expect(visible(page, page.getByRole('button', { name: /^Status/ })).first()).toBeVisible()
  await search.fill('Map')
  await expect(visible(page, page.getByRole('button', { name: /^Map/ })).first()).toBeVisible()
})
