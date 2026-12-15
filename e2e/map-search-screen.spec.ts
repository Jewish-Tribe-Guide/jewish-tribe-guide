import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { categoryWithMapPoints, defaultCommunity, ready } from './helpers'

// The map's box on a phone opens the home's search screen (board S8, map,
// Dec 14), in the address (?sheet=search), so Back closes it. A place's
// row shows it on the map, in the map's own sheet, not its page; Enter
// shows every match as pins. In a real browser: the router's entries and
// the map's own address writes are real only here (AGENTS.md).

const sheetParam = (page: Page) => new URL(page.url()).searchParams.get('sheet')

async function mappable(request: APIRequestContext, community: string) {
  const { category } = await categoryWithMapPoints(request, community)
  const res = await request.get(`/api/resources?category=${category.id}&community=${community}`)
  const all = (await res.json()).resources as { id: string; name: string; geo?: unknown }[]
  // A name no other place shares the start of, so its row is the one.
  const listing = all.find((r) => r.geo && r.name.length > 4)
  if (!listing) throw new Error(`no mappable listing in ${category.id}`)
  return { listing, category }
}

async function openMapScreen(page: Page) {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByPlaceholder(/Search name, address/).filter({ visible: true }).click()
  const screen = page.getByTestId('search-screen')
  await expect(screen).toBeVisible()
  return { community, screen }
}

test('the map’s box opens the search screen, and Back closes it on the map', { tag: '@mobile' }, async ({ page }) => {
  const { community, screen } = await openMapScreen(page)
  await expect.poll(() => sheetParam(page)).toBe('search')
  await expect(screen.getByRole('textbox', { name: 'Search resources' })).toBeFocused()
  await page.goBack()
  await expect(screen).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/${community}/map`)
  expect(sheetParam(page)).toBeNull()
  // The box focused again as the screen closed does not open it again,
  // and lets the focus go: no keyboard, not looking as if still searching.
  await expect(screen).toHaveCount(0)
  await expect(page.getByPlaceholder(/Search name, address/).filter({ visible: true })).not.toBeFocused()
})

test('a place’s row on the map’s search screen shows it on the map, not its page', { tag: '@mobile' }, async ({ page, request }) => {
  const { community, screen } = await openMapScreen(page)
  const { listing } = await mappable(request, community)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill(listing.name)
  await screen.getByTestId('search-screen-row').filter({ hasText: listing.name }).first().click()
  await expect(screen).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/${community}/map`)
  await expect.poll(() => sheetParam(page)).toBeNull()
  await expect(page.getByPlaceholder(/Search name, address/).filter({ visible: true })).toHaveValue(listing.name)
  await expect(page.getByTestId('map-listing')).toContainText(listing.name)
})

test('Enter on the map’s search screen shows every match on the map', { tag: '@mobile' }, async ({ page, request }) => {
  const { community, screen } = await openMapScreen(page)
  const { category } = await mappable(request, community)
  const box = screen.getByRole('textbox', { name: 'Search resources' })
  await box.fill(category.pluralLabel)
  await box.press('Enter')
  await expect(screen).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/${community}/map`)
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(category.pluralLabel)
  expect(sheetParam(page)).toBeNull()
  await expect(page.getByPlaceholder(/Search name, address/).filter({ visible: true })).toHaveValue(category.pluralLabel)
})
