import { expect, test } from '@playwright/test'
import { defaultCommunity, needs, ready } from './helpers'
import { onDay } from './fixedDays'
import { FEED_LIMITS } from '../src/lib/homeFeed'

// The computer home's middle ends with one button, Show more, which brings
// ten more rows in under the ones there (the owner, Dec 28: "it just opens
// more on this page. No thinking page"). In a real browser for what jsdom
// can't show: Back from a place opened far down the feed draws the home
// again, and it comes back as long as it was left.
// Pinned to a weekday midday, when places are open (fixedDays' Tuesday);
// the worker is blocked so the page's zmanim are the stand-in's.
test.use({ serviceWorkers: 'block' })

test('Show more brings ten more rows in place, and Back from a place keeps them', { tag: '@desktop' }, async ({ page }) => {
  await onDay(page, 'tuesday')
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)
  const rows = page.getByTestId('feed-post')
  await expect(page.getByTestId('feed-end')).toBeVisible()
  // The feed draws before the day's minyanim are known: those at a set
  // time come first, those by sunset once the zmanim load. Counted before
  // its four were in, Show more was blamed for the rest: 13 rows, 6 runs
  // in 30 (Dec 31).
  await expect(page.locator('[data-testid="feed-post"][data-kind="minyan"]')).toHaveCount(FEED_LIMITS.minyan)
  const first = await rows.count()
  const more = page.getByRole('button', { name: 'Show more' })
  needs((await more.count()) > 0 || null, 'more places open on a Tuesday midday than the feed’s first rows')
  // No buttons to other pages at its foot.
  await expect(page.getByTestId('feed-end').getByRole('link')).toHaveCount(0)

  const address = page.url()
  await more.click()
  await expect.poll(() => rows.count()).toBeGreaterThan(first)
  const longer = await rows.count()
  expect(longer - first).toBeLessThanOrEqual(10)
  // On this page: nothing was gone to.
  expect(page.url()).toBe(address)

  await rows.nth(longer - 1).click()
  await expect(page).not.toHaveURL(address)
  await page.goBack()
  await expect(page).toHaveURL(address)
  await expect.poll(() => rows.count()).toBe(longer)
})
