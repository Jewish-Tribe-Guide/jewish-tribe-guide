import { expect, test, type Page } from '@playwright/test'
import { defaultCommunitySlug, ready } from './helpers'

// The slow first click (Dec 6). A tap on a home category tile used to
// fetch nothing until the finger lifted, then show nothing until the page
// was drawn: on the live site, measured on a phone-speed CPU, Food took
// 0.5–1s with the old home still on screen. A tile now starts loading its
// page when a finger touches it or a pointer rests on it, and shows the tap
// at once (IntentLink). Asserted on order and on requests, never on time.

const prefetchesOf = (page: Page) => {
  const seen: string[] = []
  page.on('request', (r) => {
    if (r.headers()['next-router-prefetch']) seen.push(new URL(r.url()).pathname)
  })
  return seen
}

/** Next prefetches when the browser is idle; give it that, twice over, so
 *  "nothing yet" means nothing and not "not yet". */
const idle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const next = (fn: () => void) => requestIdleCallback(fn, { timeout: 3000 })
        next(() => next(() => setTimeout(resolve, 1000)))
      }),
  )

test('a phone tile loads its page when a finger touches it, not before', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  const prefetched = prefetchesOf(page)
  await page.goto(`/${community}`)
  await ready(page)
  const tile = page.getByTestId('category-tiles').getByRole('link').first()
  await expect(tile).toBeVisible()
  const href = (await tile.getAttribute('href'))!

  await idle(page)
  expect(prefetched.filter((p) => p === href), 'before any touch').toEqual([])

  await tile.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true })
  await expect.poll(() => prefetched.filter((p) => p === href).length, `a touch on ${href}`).toBeGreaterThan(0)
})

// The computer's categories are the side column's since board D4 (Dec 16):
// every one is on screen on every page, so loading them all up front would
// cost far more than the old home tiles did.
test('a computer’s side-column category loads its page when the pointer rests on it, not before', { tag: '@desktop' }, async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  const prefetched = prefetchesOf(page)
  await page.goto(`/${community}`)
  await ready(page)
  const tile = page.locator('[data-side-column] nav li a').first()
  await expect(tile).toBeVisible()
  const href = (await tile.getAttribute('href'))!

  await idle(page)
  expect(prefetched.filter((p) => p === href), 'before the pointer reaches it').toEqual([])

  await tile.hover()
  await expect.poll(() => prefetched.filter((p) => p === href).length, `hovering ${href}`).toBeGreaterThan(0)
})

test('a tapped tile shows the tap while its page is on its way', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  await page.goto(`/${community}`)
  await ready(page)
  const tile = page.getByTestId('category-tiles').getByRole('link').first()
  await expect(tile).toBeVisible()
  const href = (await tile.getAttribute('href'))!

  // The page's data held back, as a slow phone network would: every
  // request for it, prefetch and navigation alike, waits until let go.
  let release!: () => void
  const held = new Promise<void>((r) => (release = r))
  await page.route(
    (url) => url.pathname === href && url.searchParams.has('_rsc'),
    async (route) => {
      await held
      await route.fallback()
    },
  )

  const wash = tile.getByTestId('link-pending')
  await expect(wash).not.toHaveAttribute('data-pending')
  await tile.click()
  await expect(wash, 'the tile marks the tap before its page arrives').toHaveAttribute('data-pending', '')
  expect(new URL(page.url()).pathname, 'still on the home').toBe(`/${community}`)

  release()
  await expect(page).toHaveURL(new RegExp(`${href}$`))
})
