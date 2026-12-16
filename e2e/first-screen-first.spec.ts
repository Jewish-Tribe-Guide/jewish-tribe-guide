import { expect, test, type Page } from '@playwright/test'
import { largestCategory, ready, serverMarkup } from './helpers'

// A category page opened from inside the site draws about a screen of rows
// first and the rest just after (useFirstScreenFirst, Dec 6): Food's 75 took
// about half a second on a phone, with the home still on screen. Asserted
// on what is drawn in what order, never on time.

const COMMUNITY = 'philly'

/** Counts the rows each time the list changes, from before the tap. */
async function watchRows(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { rowCounts: number[] }
    w.rowCounts = []
    new MutationObserver(() => {
      const n = document.querySelectorAll('[data-testid="directory-row"]').length
      if (n && n !== w.rowCounts.at(-1)) w.rowCounts.push(n)
    }).observe(document.body, { childList: true, subtree: true })
  })
  return () => page.evaluate(() => (window as unknown as { rowCounts: number[] }).rowCounts)
}

test('a long category opened from the home draws a screen of rows, then the rest', async ({ page, request }) => {
  const { category, count } = await largestCategory(request, COMMUNITY)
  expect(count, `${category.id} is long enough to have rows below the first screen`).toBeGreaterThan(20)
  await page.goto(`/${COMMUNITY}`)
  await ready(page)
  const counts = await watchRows(page)

  const link = page.locator(`a[href="/${COMMUNITY}/${category.id}"]`).locator('visible=true').first()
  await link.scrollIntoViewIfNeeded()
  await link.click()
  await expect(page.getByTestId('directory-row')).toHaveCount(count)

  const seen = await counts()
  expect(seen[0], `the first draw (rows each time the list changed: ${seen.join(', ')})`).toBeLessThan(count)
  expect(seen[0]).toBeGreaterThanOrEqual(8)
  expect(seen.at(-1)).toBe(count)
})

test('the same page built on the server has every row in its HTML', async ({ request }) => {
  const { category, count } = await largestCategory(request, COMMUNITY)
  const html = serverMarkup(await (await request.get(`/${COMMUNITY}/${category.id}`)).text())
  expect(html.match(/data-testid="directory-row"/g)?.length).toBe(count)
})

test('Back to a long category lands on the row it was scrolled to', async ({ page, request }) => {
  const { category, count } = await largestCategory(request, COMMUNITY)
  await page.goto(`/${COMMUNITY}`)
  await ready(page)
  await page.locator(`a[href="/${COMMUNITY}/${category.id}"]`).locator('visible=true').first().click()
  const rows = page.getByTestId('directory-row')
  await expect(rows).toHaveCount(count)

  // By position, not by name: a chain's rows share a name, and on a
  // phone a long name drops the neighbourhood that told them apart.
  const last = rows.nth(count - 1)
  await last.scrollIntoViewIfNeeded()
  await expect(last).toBeInViewport()

  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/${COMMUNITY}$`))
  await page.goForward()
  await expect(page).toHaveURL(new RegExp(`/${category.id}$`))
  await expect(rows).toHaveCount(count)
  await expect(last, 'the last row back in view').toBeInViewport()
})
