import { expect, test } from '@playwright/test'
import { categoryWithListings, defaultCommunitySlug, ready } from './helpers'

// A phone's listing page: ‹ goes back to where the visitor was, as an app's
// does, and up to its category only when nothing of ours is behind it (the
// user, Dec 14). Real history and Next's router, so a real browser
// (AGENTS.md).

test.describe('a listing’s ‹ on a phone', { tag: '@mobile' }, () => {
  test('goes back to the search it was opened from, the typing still in it', async ({ page, request }) => {
    const community = await defaultCommunitySlug(request)
    const { category } = await categoryWithListings(request, community)
    const res = await request.get(`/api/resources?category=${category.id}&community=${community}`)
    const item = (await res.json()).resources[0] as { name: string }

    await page.goto(`/${community}`)
    await ready(page)
    await page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' }).click()
    const screen = page.getByTestId('search-screen')
    const box = screen.getByRole('textbox', { name: 'Search resources' })
    await box.fill(item.name)
    await screen.getByTestId('search-screen-row').filter({ hasText: item.name }).first().click()
    const listing = page.getByTestId('listing-page')
    await expect(listing).toBeVisible()

    await page.locator('header').getByRole('button', { name: category.pluralLabel }).click()
    // Hidden rather than gone: Next keeps the page it left, out of sight.
    await expect(listing).toBeHidden()
    await expect(screen).toBeVisible()
    await expect(box).toHaveValue(item.name)
    await expect(screen.getByTestId('search-screen-row').filter({ hasText: item.name }).first()).toBeVisible()
    await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBe('search')
    expect(new URL(page.url()).pathname).toBe(`/${community}`)
  })

  test('goes up to its category when it was opened from another site', async ({ page, request }) => {
    const community = await defaultCommunitySlug(request)
    const { category } = await categoryWithListings(request, community)
    const res = await request.get(`/api/resources?category=${category.id}&community=${community}`)
    const item = (await res.json()).resources[0] as { id: string; name: string }

    // Another site's page behind it, as a link tapped in a chat or a search
    // engine's results leaves: history has an entry, but not one of ours.
    await page.goto('data:text/html,<p>elsewhere</p>')
    await page.goto(`/${community}/${category.id}/${item.id}`)
    await ready(page)
    const listing = page.getByTestId('listing-page')
    await expect(listing).toBeVisible()

    await page.locator('header').getByRole('button', { name: category.pluralLabel }).click()
    await expect(listing).toHaveCount(0)
    await expect(page.getByRole('button', { name: `Show details for ${item.name}` }).first()).toBeVisible()
    await expect.poll(() => new URL(page.url()).pathname).toBe(`/${community}/${category.id}`)
  })
})

// Every page-level ‹ does the same, not only a listing's (the user, Dec 14:
// Validated today's ‹ "didn't go back"). A category opened from Browse goes
// back to Browse, where up would be home.
test.describe('a page’s ‹ on a phone', { tag: '@mobile' }, () => {
  test('goes back to the screen it was opened from', async ({ page, request }) => {
    const community = await defaultCommunitySlug(request)
    const { category } = await categoryWithListings(request, community)
    await page.goto(`/${community}/browse`)
    await ready(page)
    await page.locator('main').getByRole('link', { name: new RegExp(`^${category.pluralLabel}`) }).first().click()
    await page.waitForURL((url) => url.pathname === `/${community}/${category.id}`)
    await page.locator('header').getByRole('button', { name: category.pluralLabel }).click()
    await page.waitForURL((url) => url.pathname === `/${community}/browse`)
  })

  test('goes up when nothing of ours is behind it', async ({ page, request }) => {
    const community = await defaultCommunitySlug(request)
    const { category } = await categoryWithListings(request, community)
    await page.goto('data:text/html,<p>elsewhere</p>')
    await page.goto(`/${community}/${category.id}`)
    await ready(page)
    await page.locator('header').getByRole('button', { name: category.pluralLabel }).click()
    await page.waitForURL((url) => url.pathname === `/${community}`)
  })
})
