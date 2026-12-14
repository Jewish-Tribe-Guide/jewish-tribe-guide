import { expect, test, type Page } from '@playwright/test'
import { categoryWithDistances, defaultCommunity, ready } from './helpers'
import { DAYS } from './fixedDays'

// A phone's home search takes the whole screen (boards S4–S7, Dec 14), as
// WhatsApp's does: its own address (?sheet=search), so Back closes it. In a
// real browser: Next's router and popstate's order are real only here
// (AGENTS.md).

const sheetParam = (page: Page) => new URL(page.url()).searchParams.get('sheet')

async function openScreen(page: Page) {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)
  await page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' }).click()
  const screen = page.getByTestId('search-screen')
  await expect(screen).toBeVisible()
  return { community, screen }
}

test('tapping the home box opens the search screen, and Back closes it on the home', { tag: '@mobile' }, async ({ page }) => {
  const { community, screen } = await openScreen(page)
  await expect.poll(() => sheetParam(page)).toBe('search')
  // It covers the page: the header and the tab bar are under it.
  const box = (await screen.boundingBox())!
  expect(box.y).toBe(0)
  expect(box.height).toBe(page.viewportSize()!.height)
  // Before typing: the kinds of place, in a row, and Right now.
  await expect(screen.getByTestId('search-screen-tiles')).toBeVisible()
  await expect(screen.getByRole('heading', { name: 'Right now' })).toBeVisible()
  await expect(screen.getByRole('textbox', { name: 'Search resources' })).toBeFocused()

  await page.goBack()
  await expect(screen).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/${community}`)
  expect(sheetParam(page)).toBeNull()
  await page.goForward()
  await expect(page.getByTestId('search-screen')).toBeVisible()

  // Its own chevron is Back.
  await page.getByTestId('search-screen-back').click()
  await expect(page.getByTestId('search-screen')).toHaveCount(0)
  expect(sheetParam(page)).toBeNull()
  // The home box has the focus back, for a screen reader, and that alone
  // doesn't open it again; a tap on it does.
  const home = page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' })
  await expect(home).toBeFocused()
  await page.waitForTimeout(500)
  await expect(page.getByTestId('search-screen')).toHaveCount(0)
  await home.click()
  await expect(page.getByTestId('search-screen')).toBeVisible()
})

test('a reload on ?sheet=search opens the screen over everything', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}?sheet=search`)
  await ready(page)
  const screen = page.getByTestId('search-screen')
  await expect(screen).toBeVisible()
  const band = (await screen.getByTestId('search-screen-band').boundingBox())!
  expect(band.y).toBe(0)
})

test('typed, the tiles go and the rows are the page’s, nearest first', { tag: '@mobile' }, async ({ page, request }) => {
  const { category } = await categoryWithDistances(request, await defaultCommunity(page))
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill(category.pluralLabel)
  const rows = screen.getByTestId('search-screen-row')
  await expect(rows.first()).toBeVisible()
  await expect(screen.getByTestId('search-screen-tiles')).toHaveCount(0)
  await expect(screen.getByRole('heading', { name: 'Right now' })).toHaveCount(0)
  // No answer card above them (S5).
  await expect(screen.getByTestId('search-lines')).toHaveCount(0)
  const miles = (await rows.allInnerTexts()).map((t) => /([\d.]+) mi\b/.exec(t)?.[1]).filter(Boolean).map(Number)
  expect(miles.length, 'the rows say how far').toBeGreaterThan(1)
  expect(miles, 'nearest first').toEqual([...miles].sort((a, b) => a - b))
})

test('nothing found: says so, with Ask in a WhatsApp group and Add', { tag: '@mobile' }, async ({ page }) => {
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill('zqxw qvvjk')
  const nothing = screen.getByTestId('search-nothing')
  await expect(nothing).toContainText('Nothing in the guide for “zqxw qvvjk”.')
  await expect(nothing.getByRole('button', { name: 'Ask in a WhatsApp group' })).toBeVisible()
  await expect(nothing.getByRole('button', { name: /Add zqxw qvvjk/ })).toBeVisible()
})

test.describe('late at night', () => {
  // fixedDays' Tuesday, at 11:50 PM: every mincha of the day is over.
  test.use({ serviceWorkers: 'block' })
  test('a minyan search with none left says so, as Minyanim by time does', { tag: '@mobile' }, async ({ page }) => {
    await page.route('**/api/zmanim?**', (route) => route.fulfill({ json: { ok: true, data: DAYS.tuesday.zmanim } }))
    await page.clock.setFixedTime(new Date('2026-10-13T23:50:00-04:00'))
    const { screen } = await openScreen(page)
    await screen.getByRole('textbox', { name: 'Search resources' }).fill('mincha tonight')
    await expect(screen.getByTestId('search-screen-minyanim-none')).toHaveText('No more Mincha today.')
  })
})

test('closing the screen empties its box', { tag: '@mobile' }, async ({ page }) => {
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill('zqxw')
  await page.goBack()
  await expect(screen).toHaveCount(0)
  await expect(page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' })).toHaveValue('')
})

test('a row opens its listing', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithDistances(request, community)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`, { timeout: 45_000 })).json()
  const place = (body.resources as { name: string }[])[0]!
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill(place.name)
  await screen.getByTestId('search-screen-row').filter({ hasText: place.name }).first().click()
  await page.waitForURL((url) => url.pathname.startsWith(`/${community}/${category.id}/`))
  // The home is kept alive, hidden, behind the page it went to.
  await expect(page.getByTestId('search-screen')).toBeHidden()
  await expect(page.getByText(place.name).filter({ visible: true }).first()).toBeVisible()
})

// The Oct 13 bug, from the phone's screen: a second search to a page
// already visited showed the whole list, the box empty.
test('Enter goes to the rows’ page, and a second search there lands on it', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithDistances(request, community)
  const { screen } = await openScreen(page)
  const box = screen.getByRole('textbox', { name: 'Search resources' })
  await box.fill(category.pluralLabel)
  await expect(screen.getByTestId('search-screen-row').first()).toBeVisible()
  await box.press('Enter')
  await page.waitForURL((url) => url.pathname === `/${community}/${category.id}`)
  await expect(page.getByTestId('search-screen')).toBeHidden()

  await page.goBack()
  await page.waitForURL((url) => url.pathname === `/${community}`)
  const again = page.getByTestId('search-screen').or(page.getByTestId('phone-hero')).first()
  if (!(await page.getByTestId('search-screen').isVisible())) await page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' }).click()
  const box2 = page.getByTestId('search-screen').getByRole('textbox', { name: 'Search resources' })
  await expect(again).toBeVisible()
  await box2.fill(`${category.pluralLabel} near me`)
  await expect(page.getByTestId('search-screen-row').first()).toBeVisible()
  await box2.press('Enter')
  await page.waitForURL((url) => url.pathname === `/${community}/${category.id}` && url.searchParams.has('q'))
  await expect(page.getByRole('searchbox').filter({ visible: true }).first()).not.toHaveValue('')
})
